"""Public presentation settings shared by rehearsal and the VPS override."""
IMAGE='busybox@sha256:5b0da975d434fb4475a57a353c505122dffbe8b066b7414a3a4391e20bc41028'


def mail_settings(host):
    return {
        'GOTRUE_MAILER_TEMPLATES_CONFIRMATION':f'http://{host}:8080/confirmation.html',
        'GOTRUE_MAILER_TEMPLATES_RECOVERY':f'http://{host}:8080/recovery.html',
        'GOTRUE_MAILER_SUBJECTS_CONFIRMATION':'SportBuddy78 — подтверждение регистрации',
        'GOTRUE_MAILER_SUBJECTS_RECOVERY':'SportBuddy78 — восстановление пароля',
        'GOTRUE_MAILER_OTP_LENGTH':'6',
        'GOTRUE_MAILER_OTP_EXP':'600',
    }
