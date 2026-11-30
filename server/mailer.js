import nodemailer from "nodemailer";

export function createMailer(cfg, log) {
  if (!cfg.smtpUrl) {
    log("warn", "SMTP_URL not set: email notifications disabled (orders are still saved)");
    return { enabled: false, async send() {} };
  }
  const transport = nodemailer.createTransport(cfg.smtpUrl);
  return {
    enabled: true,
    async send({ to, subject, text, replyTo }) {
      await transport.sendMail({
        from: cfg.mailFrom || cfg.orderEmail,
        to: to || cfg.orderEmail,
        replyTo,
        subject,
        text,
      });
    },
  };
}
