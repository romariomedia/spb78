"""Disposable GoTrue + SMTP test. The entire network has only loopback."""
import email, email.policy, http.client, json, os, pathlib, queue, re, secrets
import socket, socketserver, subprocess, threading, time

ROOT = pathlib.Path(__file__).resolve().parent
letters = queue.Queue()
containers = []


class SMTP(socketserver.StreamRequestHandler):
    def handle(self):
        self.connection.settimeout(10)
        self.wfile.write(b'220 localhost ESMTP\r\n')
        while line := self.rfile.readline(4096):
            verb = line.split()[0].upper()
            if verb == b'QUIT':
                self.wfile.write(b'221 Bye\r\n')
                return
            if verb == b'DATA':
                self.wfile.write(b'354 Send\r\n')
                buf = bytearray()
                while item := self.rfile.readline(8192):
                    if item == b'.\r\n':
                        break
                    buf.extend(item)
                    if len(buf) > 200000:
                        return
                letters.put(bytes(buf))
            self.wfile.write(b'250 OK\r\n')


def docker(*args, data=None):
    return subprocess.run(['docker', *args], input=data, text=True, capture_output=True,
                          timeout=30, check=True).stdout.strip()


def launch(*args):
    cid = docker('run','--rm','--pull=never','--log-driver','none','--memory','320m',
                 '--cpus','1','-d',*args)
    containers.append(cid)
    return cid


def call(path, body=None):
    c = http.client.HTTPConnection('127.0.0.1',9999,timeout=12)
    try:
        c.request('POST' if body else 'GET',path,json.dumps(body) if body else None,
                  {'Content-Type':'application/json'})
        r = c.getresponse()
        if not 200 <= r.status < 300:
            raise RuntimeError('HTTP_'+str(r.status))
        return json.loads(r.read() or b'{}')
    finally:
        c.close()


def code(subject):
    msg=email.message_from_bytes(letters.get(timeout=6),policy=email.policy.default)
    html=msg.get_body(preferencelist=('html',)).get_content()
    matches=re.findall(r'>([0-9]{6})<',html)
    if len(matches)!=1 or str(msg['Subject'])!=subject or 'SPORTBUDDY' not in html or 'href=' in html:
        raise RuntimeError('MAIL_CONTENT')
    return matches[0]


def run():
    global step
    step='POSTGRES'
    pg=launch('--network','none','--tmpfs','/var/lib/postgresql/data:rw,size=180m',
              '-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine','-c','listen_addresses=127.0.0.1')
    for _ in range(60):
        try:
            docker('exec',pg,'pg_isready','-h','127.0.0.1','-U','postgres')
            break
        except subprocess.CalledProcessError:
            time.sleep(.5)
    docker('exec','-i',pg,'psql','-X','-v','ON_ERROR_STOP=1','-U','postgres',
           data='CREATE SCHEMA auth; ALTER ROLE postgres SET search_path=auth,public;')
    step='ISOLATION'
    pid=int(docker('inspect','-f','{{.State.Pid}}',pg))
    with open(f'/proc/{pid}/ns/net','rb',buffering=0) as ns:
        os.setns(ns.fileno(),os.CLONE_NEWNET)
    if [n for _,n in socket.if_nameindex()]!=['lo']:
        raise RuntimeError('NETWORK')
    smtp=socketserver.ThreadingTCPServer(('127.0.0.1',2525),SMTP)
    threading.Thread(target=smtp.serve_forever,daemon=True).start()
    step='TEMPLATES'
    net='container:'+pg
    launch('--network',net,'--read-only','--cap-drop','ALL','--user','65534:65534',
           '-v',str(ROOT/'auth-mail-templates')+':/mail:ro',IMAGE,'httpd','-f','-p','8080','-h','/mail')
    step='AUTH'
    env={'GOTRUE_API_HOST':'127.0.0.1','GOTRUE_API_PORT':'9999','API_EXTERNAL_URL':'http://127.0.0.1:9999',
         'GOTRUE_SITE_URL':'http://127.0.0.1:8080','GOTRUE_DB_DRIVER':'postgres',
         'GOTRUE_DB_DATABASE_URL':'postgres://postgres@127.0.0.1:5432/postgres?sslmode=disable',
         'GOTRUE_JWT_SECRET':secrets.token_hex(32),'GOTRUE_EXTERNAL_EMAIL_ENABLED':'true',
         'GOTRUE_MAILER_AUTOCONFIRM':'false','GOTRUE_SMTP_HOST':'127.0.0.1','GOTRUE_SMTP_PORT':'2525',
         'GOTRUE_SMTP_ADMIN_EMAIL':'noreply@example.org','GOTRUE_SMTP_MAX_FREQUENCY':'1s',
         'GOTRUE_RATE_LIMIT_EMAIL_SENT':'20',**mail_settings('127.0.0.1')}
    launch('--network',net,*[x for k,v in env.items() for x in ('-e',k+'='+v)],'supabase/gotrue:v2.196.0')
    for _ in range(60):
        try:
            call('/health')
            break
        except (OSError,RuntimeError):
            time.sleep(.5)
    else:
        raise RuntimeError('HEALTH')
    addr='sb78-fixture@example.org'
    step='SIGNUP'
    call('/signup',{'email':addr,'password':'Demo-'+secrets.token_hex(15)})
    step='CONFIRMATION'
    otp=code(env['GOTRUE_MAILER_SUBJECTS_CONFIRMATION'])
    if not call('/verify',{'type':'email','email':addr,'token':otp}).get('access_token'):
        raise RuntimeError('SESSION')
    print('SIGNUP_OTP_OK',flush=True)
    time.sleep(2)
    step='RECOVERY'
    call('/recover',{'email':addr})
    otp=code(env['GOTRUE_MAILER_SUBJECTS_RECOVERY'])
    if not call('/verify',{'type':'recovery','email':addr,'token':otp}).get('access_token'):
        raise RuntimeError('SESSION')
    print('RECOVERY_OTP_OK',flush=True)


if __name__=='__main__':
    from sb78_mail_settings import IMAGE,mail_settings
    step='START'
    try:
        run()
    except Exception as e:
        print('REHEARSAL_FAILED',step,str(e) if type(e) is RuntimeError else type(e).__name__)
        raise SystemExit(1)
    finally:
        for cid in reversed(containers):
            subprocess.run(['docker','rm','-f',cid],capture_output=True,timeout=20)
    print('ISOLATED_MAIL_OK')
