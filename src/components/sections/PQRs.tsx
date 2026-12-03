import { useState } from "react";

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
    setSubmitting(true);

    try {
      const formDataToSend = new FormData();
      formDataToSend.append("name", formData.name);
      formDataToSend.append("email", formData.email);
      formDataToSend.append("phone", formData.phone);
      formDataToSend.append("type", formData.type);
      formDataToSend.append("subject", formData.subject);
      formDataToSend.append("message", formData.message);

      const res = await fetch("/api/pqrs", {
        method: "POST",
        body: formDataToSend,
      });

      const result = await res.json();

      if (result.success) {
        showNotification(result.message, "success");
        setFormData({ name: "", email: "", phone: "", type: "", subject: "", message: "" });
      } else {
        showNotification(result.message, "error");
      }
    } catch (error) {
      showNotification(
        "Error al enviar la solicitud. Por favor intenta nuevamente.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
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
            Respondemos en un plazo máximo de <strong>15 días hábiles</strong>. Recibirás una confirmación inmediata
            por correo con tu número de radicado.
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

          <button type="submit" disabled={submitting} className="btn">
            {submitting ? "Enviando solicitud..." : "Enviar solicitud"}
          </button>

          <p className="hint">
            Al enviar esta solicitud aceptas que PROFUSO procese tus datos personales de acuerdo con su política de
            privacidad.
          </p>
        </form>
      </div>
    </section>
  );
}
