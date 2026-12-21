"""Install only the auth template sidecar and auth mail settings on the SB78 VPS."""
import json,os,pathlib,subprocess,sys,tempfile,yaml
from sb78_mail_settings import IMAGE,mail_settings

root=pathlib.Path('/opt/supabase/supabase/docker')
override=root/'docker-compose.override.yml'
folder=pathlib.Path('/etc/sportbuddy78/mail-v1')
source=pathlib.Path(__file__).resolve().parent/'auth-mail-templates'
service='sb78-mail'
files=('confirmation.html','recovery.html')
settings=mail_settings(service)


def run(*cmd):
    return subprocess.run(cmd,cwd=root,capture_output=True,check=True,timeout=125).stdout


def compose(overlay,*args):
    return run('docker','compose','-p','supabase','--env-file','.env','-f','docker-compose.yml','-f',str(overlay),*args)


def config(overlay):
    return json.loads(compose(overlay,'config','--format','json'))


def inspect(container):
    return json.loads(run('docker','inspect',container))[0]


def check(condition,reason):
    if not condition:
        raise RuntimeError(reason)


def verify_env(auth,c):
    existing=dict(x.split('=',1) for x in c['Config']['Env'] if '=' in x)
    check(auth['image']==c['Config']['Image']=='supabase/gotrue:v2.196.0','IMAGE_CHANGED')
    check(all(existing.get(k)==v for k,v in auth['environment'].items()),'ENV_CHANGED')
    check(c['Image']==json.loads(run('docker','image','inspect',auth['image']))[0]['Id'],'LOCAL_IMAGE_CHANGED')
    check(c['State']['Health']['Status']=='healthy','AUTH_NOT_HEALTHY')


def patch(old):
    additions={'auth':{'environment':settings,'depends_on':{service:{'condition':'service_healthy'}}},
               service:{'image':IMAGE,'user':'65534:65534','read_only':True,'restart':'unless-stopped',
                 'cap_drop':['ALL'],'security_opt':['no-new-privileges:true'],'pids_limit':16,
                 'mem_limit':'32m','volumes':[str(folder)+':/mail:ro'],
                 'command':['httpd','-f','-p','8080','-h','/mail'],
                 'healthcheck':{'test':['CMD-SHELL',' && '.join('wget -qO- http://127.0.0.1:8080/'+f+' | grep -Fq "{{ .Token }}"' for f in files)],'interval':'30s','start_period':'5s','timeout':'4s','retries':3}}}
    tail=yaml.safe_dump(additions,allow_unicode=True,sort_keys=False)
    return old+b'\n  # SportBuddy78 internal OTP mail\n'+''.join('  '+s+'\n' for s in tail.splitlines()).encode()


def probe(container):
    pid=inspect(container)['State']['Pid']
    for name in files:
        body=run('nsenter','-t',str(pid),'-n','curl','--noproxy','*','--max-time','5','-fsS','http://127.0.0.1:8080/'+name)
        check(body==(source/name).read_bytes(),'CONTENT_MISMATCH')


def up(name):
    compose(override,'up','-d','--no-deps','--pull','never','--wait','--wait-timeout','80',name)


def install():
    check(os.geteuid()==0 and sys.argv[1:]==['--apply-mail'],'EXPLICIT_INSTALL_REQUIRED')
    check(not override.is_symlink() and override.stat().st_uid==0 and override.stat().st_mode&0o777==0o600,'CHECK_OVERRIDE')
    old=override.read_bytes()
    base=config(override)
    auth=base['services']['auth']
    check(not settings.keys() & auth['environment'].keys() and service not in base['services'],'ALREADY_CONFIGURED')
    verify_env(auth,inspect('supabase-auth'))
    check(not folder.exists() and not folder.is_symlink(),'MAIL_DIRECTORY_EXISTS')
    for name in files:
        body=(source/name).read_bytes()
        check(body.count(b'{{ .Token }}')==1 and b'ConfirmationURL' not in body,'CHECK_TEMPLATE')
    os.umask(0o077)
    temp=pathlib.Path(tempfile.mkdtemp(prefix='.sb78-mail-',dir=root))
    backup=temp/'original.yml'
    backup.write_bytes(old)
    candidate=temp/'candidate.yml'
    candidate.write_bytes(patch(old))
    before=config(override)
    check(base==before,'COMPOSE_DRIFT')
    after=config(candidate)
    # Normalized Compose models must differ only in the two allowed sections.
    expected=json.loads(json.dumps(base))
    expected['services']['auth']['environment'].update(settings)
    expected['services']['auth']['depends_on'][service]={'condition':'service_healthy','required':True}
    extra=after['services'].pop(service)
    check(extra['image']==IMAGE and not extra.get('ports') and after==expected,'UNEXPECTED_COMPOSE_DIFF')
    print('MAIL_BACKUP',backup,flush=True)
    folder.mkdir()
    folder.chmod(0o755)
    for name in files:
        (folder/name).write_bytes((source/name).read_bytes())
        (folder/name).chmod(0o644)
    check(override.read_bytes()==old,'OVERRIDE_CHANGED')
    os.replace(candidate,override)
    changed=False
    cid=None
    try:
        up(service)
        cid=compose(override,'ps','-q',service).decode().strip()
        probe(cid)
        print('TEMPLATE_HTTP_OK',flush=True)
        changed=True
        up('auth')
        verify_env(expected['services']['auth'],inspect('supabase-auth'))
        for name in files:
            body=run('docker','run','--rm','--pull=never','--network','container:supabase-auth','--read-only','--cap-drop','ALL','--user','65534:65534',IMAGE,'wget','-T','5','-qO-','http://sb78-mail:8080/'+name)
            check(body==(source/name).read_bytes(),'AUTH_TEMPLATE_FETCH_FAILED')
        print('AUTH_MAIL_ACTIVE')
    except BaseException:
        restored=temp/'restore.yml'
        restored.write_bytes(old)
        os.replace(restored,override)
        if changed:
            up('auth')
        verify_env(auth,inspect('supabase-auth'))
        print('AUTH_ORIGINAL_RESTORED')
        if cid:
            run('docker','rm','-f',cid)
        if cid and all((folder/n).read_bytes()==(source/n).read_bytes() for n in files):
            for name in files:
                (folder/name).unlink()
            folder.rmdir()
        raise


if __name__=='__main__':
    try:
        install()
    except Exception as e:
        print('MAIL_INSTALL_FAILED',str(e) if type(e) is RuntimeError else type(e).__name__)
        sys.exit(1)
