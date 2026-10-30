export default function handler(req, res) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  return res.status(503).send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <title>503 — Service Unavailable</title>

  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      min-height: 100vh;
      display: flex;
      justify-content: center;
      align-items: center;
      background:
        radial-gradient(ellipse at center, #171717 0%, #080808 65%, #000 100%);
      color: #fff;
      font-family: Arial, Helvetica, sans-serif;
      text-align: center;
      padding: 24px;
    }

    .container {
      width: 100%;
      max-width: 900px;
    }

    .error-code {
      color: #999;
      font-size: 15px;
      letter-spacing: 8px;
      margin-bottom: 48px;
    }

    h1 {
      font-size: clamp(28px, 4vw, 48px);
      font-weight: 600;
      letter-spacing: -1px;
      margin-bottom: 38px;
    }

    .message {
      color: #aaa;
      font-size: clamp(15px, 2vw, 22px);
      line-height: 1.9;
    }

    .status {
      color: #777;
      font-size: 13px;
      letter-spacing: 5px;
      margin-top: 85px;
    }

    @media (max-width: 600px) {
      .error-code {
        font-size: 11px;
        letter-spacing: 5px;
      }

      h1 {
        font-size: 28px;
      }

      .status {
        margin-top: 60px;
      }
    }
  </style>
</head>

<body>
  <main class="container">

    <div class="error-code">
      503 — SERVICE UNAVAILABLE
    </div>

    <h1>Service Temporarily Unavailable</h1>

    <p class="message">
      Our website is temporarily unavailable.<br>
      Please try again later.
    </p>

    <div class="status">
      HTTP STATUS: 503
    </div>

  </main>
</body>
</html>
  `);
}
