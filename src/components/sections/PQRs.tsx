import { useState } from "react";
import { reserveWhatsAppWindow, sendToWhatsApp, postWithTimeout } from "@lib/whatsapp";

const PQR_TYPES = [
  { value: "peticion", label: "Petición", help: "Solicitud de información, documentos o trámites." },
  { value: "queja", label: "Queja", help: "Manifestación de inconformidad sobre un servicio o atención." },
  { value: "reclamo", label: "Reclamo", help: "Exigencia sobre el cumplimiento de un derecho o servicio." },
  { value: "sugerencia", label: "Sugerencia", help: "Propuesta para mejorar nuestros servicios." },
  { value: "felicitacion", label: "Felicitación", help: "Reconocimiento positivo sobre nuestro servicio." },
];

export default function PQRs() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    type: "",
    subject: "",
    message: "",
  });
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notification, setNotification] = useState<{
    show: boolean;
    message: string;
    type: "success" | "error";
  }>({
    show: false,
    message: "",
    type: "success",
  });

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const showNotification = (message: string, type: "success" | "error") => {
    setNotification({ show: true, message, type });
    setTimeout(() => {
      setNotification({ show: false, message: "", type: "success" });
    }, 5000);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // La pestaña se abre aquí, dentro del clic, para que el navegador no la bloquee.
    const waWindow = reserveWhatsAppWindow();
    setSubmitting(true);

    // Primero se radica la PQR (correo + número de radicado) y luego se envía a WhatsApp.
    const body = new FormData();
    body.append("name", formData.name);
    body.append("email", formData.email);
    body.append("phone", formData.phone);
    body.append("type", formData.type);
    body.append("subject", formData.subject);
    body.append("message", formData.message);
    const result = await postWithTimeout("/api/pqrs", body);
    const radicado: string | undefined = result?.success ? result.radicado : undefined;

    const typeLabel = PQR_TYPES.find((t) => t.value === formData.type)?.label ?? formData.type;
    const text = [
      `*Nueva PQR - ${typeLabel}*`,
      radicado ? `*Radicado:* ${radicado}` : null,
      "",
      `*Nombre:* ${formData.name}`,
      `*Correo:* ${formData.email}`,
      formData.phone ? `*Teléfono:* ${formData.phone}` : null,
      `*Asunto:* ${formData.subject}`,
      "",
      "*Descripción:*",
      formData.message,
    ]
      .filter((l) => l !== null)
      .join("\n");

    sendToWhatsApp(waWindow, text);
    showNotification(
      radicado
        ? `Tu solicitud quedó radicada con el número ${radicado}. Envía el mensaje en WhatsApp para completar.`
        : "Te llevamos a WhatsApp para enviar tu solicitud a PROFUSO.",
      "success",
    );
    setFormData({ name: "", email: "", phone: "", type: "", subject: "", message: "" });
    setAccepted(false);
    setSubmitting(false);
  };

  return (
    <section id="pqrs" className="section section--alt" aria-label="PQRs y atención al cliente">
      <div className="container vx-split">
        <div data-animate>
          <h2>PQRs y atención al cliente</h2>
          <p className="lead">
            Las peticiones, quejas y reclamos son el canal formal para comunicarte con nosotros.
          </p>

          <ul className="vx-types">
            {PQR_TYPES.map((type) => (
              <li key={type.value}>
                <b>{type.label}</b>
                <span>{type.help}</span>
              </li>
            ))}
          </ul>

          <p className="vx-note">
            Al enviar, tu solicitud se radica y se abre WhatsApp con toda la información para enviarla al
            <strong>320 855 4400</strong>. Respondemos en un plazo máximo de <strong>15 días hábiles</strong>.
          </p>
        </div>

        <form
          data-animate
          style={{ ["--d" as string]: "90ms" }}
          onSubmit={handleSubmit}
          className="vx-form vx-pqr-form"
        >
          {notification.show && (
            <div
              role="status"
              className={`vx-notice ${notification.type === "success" ? "vx-notice--ok" : "vx-notice--err"}`}
            >
              {notification.message}
            </div>
          )}

          <div className="field">
            <label htmlFor="pqr-type">Tipo de solicitud</label>
            <select
              className="input"
              id="pqr-type"
              name="type"
              value={formData.type}
              onChange={handleChange}
              required
            >
              <option value="">Selecciona el tipo de solicitud</option>
              {PQR_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="pqr-name">Nombre completo</label>
            <input
              className="input"
              type="text"
              id="pqr-name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="Tu nombre completo"
              required
              minLength={3}
              maxLength={100}
              autoComplete="name"
            />
          </div>

          <div className="vx-form__row">
            <div className="field">
              <label htmlFor="pqr-email">Correo electrónico</label>
              <input
                className="input"
                type="email"
                id="pqr-email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="tu@email.com"
                required
                autoComplete="email"
              />
            </div>
            <div className="field">
              <label htmlFor="pqr-phone">Teléfono (opcional)</label>
              <input
                className="input"
                type="tel"
                id="pqr-phone"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="320 123 4567"
                maxLength={15}
                autoComplete="tel"
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="pqr-subject">Asunto</label>
            <input
              className="input"
              type="text"
              id="pqr-subject"
              name="subject"
              value={formData.subject}
              onChange={handleChange}
              placeholder="Breve descripción del asunto"
              required
              minLength={5}
              maxLength={150}
            />
          </div>

          <div className="field">
            <label htmlFor="pqr-message">Descripción detallada</label>
            <textarea
              className="input"
              id="pqr-message"
              name="message"
              value={formData.message}
              onChange={handleChange}
              rows={5}
              placeholder="Describe tu solicitud de manera detallada"
              required
              minLength={20}
              maxLength={2000}
            ></textarea>
            <span className="hint num">{formData.message.length}/2000</span>
          </div>

          <label className="vx-check">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required />
            <span>
              Acepto los <a className="link" href="/terminos" target="_blank">términos y condiciones</a> y autorizo
              el tratamiento de mis datos según la{" "}
              <a className="link" href="/politica-de-datos" target="_blank">política de datos personales</a>.
            </span>
          </label>

          <button type="submit" disabled={submitting || !accepted} className="btn">
            {submitting ? "Radicando y abriendo WhatsApp..." : "Enviar por WhatsApp"}
          </button>
        </form>
      </div>
    </section>
  );
}
