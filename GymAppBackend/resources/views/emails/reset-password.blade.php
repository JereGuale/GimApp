<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Recuperación de Contraseña - GigaFit Gym</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background-color: #0B0F14;
            margin: 0;
            padding: 20px 12px;
        }
        .container {
            max-width: 560px;
            margin: 0 auto;
            background-color: #111827;
            border: 1px solid #1F2937;
            border-radius: 18px;
            overflow: hidden;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
        }
        .header {
            background: linear-gradient(135deg, #FF6A1A 0%, #EA580C 100%);
            padding: 28px 24px;
            text-align: center;
        }
        .logo-wrap {
            display: inline-block;
            background-color: #FFFFFF;
            border-radius: 16px;
            padding: 8px;
            margin-bottom: 12px;
            box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2);
        }
        .logo-img {
            width: 64px;
            height: 64px;
            display: block;
            object-fit: contain;
        }
        .header h1 {
            margin: 0;
            color: #FFFFFF;
            font-size: 24px;
            font-weight: 800;
            letter-spacing: 0.6px;
        }
        .header p {
            margin: 4px 0 0;
            color: rgba(255, 255, 255, 0.9);
            font-size: 13px;
            font-weight: 600;
        }
        .content {
            padding: 34px 28px;
            color: #CBD5E1;
        }
        .greeting {
            font-size: 18px;
            font-weight: 700;
            margin-bottom: 14px;
            color: #F8FAFC;
        }
        .message {
            font-size: 15px;
            line-height: 1.6;
            margin-bottom: 24px;
            color: #94A3B8;
        }
        .code-container {
            background-color: #0B0F14;
            border: 2px solid #FF6A1A;
            border-radius: 14px;
            padding: 24px 16px;
            text-align: center;
            margin: 24px 0;
        }
        .code-label {
            color: #94A3B8;
            font-size: 12px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 1.2px;
            margin-bottom: 10px;
        }
        .code {
            font-size: 40px;
            font-weight: 900;
            color: #FF6A1A;
            letter-spacing: 8px;
            font-family: 'Courier New', monospace;
        }
        .expiry {
            margin-top: 18px;
            padding: 12px 14px;
            background: rgba(255, 106, 26, 0.12);
            border-left: 3px solid #FF6A1A;
            border-radius: 6px;
            font-size: 13.5px;
            color: #FDBA74;
        }
        .warning {
            margin-top: 16px;
            padding: 14px;
            background: rgba(239, 68, 68, 0.1);
            border-left: 3px solid #EF4444;
            border-radius: 6px;
            font-size: 13px;
            color: #FCA5A5;
        }
        .footer {
            padding: 20px 24px;
            background-color: #0B0F14;
            text-align: center;
            color: #64748B;
            font-size: 12px;
            border-top: 1px solid #1F2937;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <div class="logo-wrap">
                <img src="https://gim-app-pink.vercel.app/gigafit-gym-logo.png" alt="GigaFit Gym" class="logo-img" />
            </div>
            <h1>GIGAFIT GYM</h1>
            <p>Tu gimnasio en tu mano</p>
        </div>

        <div class="content">
            <div class="greeting">¡Hola!</div>

            <div class="message">
                Recibimos una solicitud para restablecer tu contraseña. Usa el siguiente código de verificación en la aplicación:
            </div>

            <div class="code-container">
                <div class="code-label">Tu Código de Verificación</div>
                <div class="code">{{ $code }}</div>
            </div>

            <div class="expiry">
                ⏱ Este código expirará en <strong>15 minutos</strong>.
            </div>

            <div class="warning">
                Si no solicitaste este cambio, ignora este correo. Tu contraseña permanecerá segura.
            </div>
        </div>

        <div class="footer">
            <p style="margin: 0 0 4px;">Este es un correo automático, por favor no respondas.</p>
            <p style="margin: 0;">&copy; {{ date('Y') }} GigaFit Gym. Todos los derechos reservados.</p>
        </div>
    </div>
</body>
</html>
