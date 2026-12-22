import nodemailer from 'nodemailer';
import type { Config } from '../config.ts';

export type Mail = { to: string; subject: string; text: string; html?: string };
export type Mailer = { enabled: boolean; send(mail: Mail): Promise<void> };

export function createMailer(config: Config, log: (message: string) => void): Mailer {
  if (!config.smtpUrl) return {
    enabled: false,
    // Sans serveur d'e-mail, le message n'est lisible que par la personne qui gère le serveur.
    async send(m) { log(`Aucun SMTP_URL : e-mail non envoyé.\nSujet : ${m.subject}\n${m.text}`); },
  };
  const transport = nodemailer.createTransport({ url: config.smtpUrl, connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000 });
  return { enabled: true, async send(m) { await transport.sendMail({ from: config.mailFrom, ...m }); } };
}
