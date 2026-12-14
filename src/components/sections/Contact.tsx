import { useState } from "react";
import { Icon } from "@iconify/react";
import { useFetchData } from "@lib/hooks/useFetchData";
import { reserveWhatsAppWindow, sendToWhatsApp, postWithTimeout } from "@lib/whatsapp";
import type { Service, ContactInfo as ContactInfoType, SocialLink as SocialLinkType } from "@lib/models";
import { SOCIAL_PROFILES, isOfficialNetwork } from "@lib/social";

interface Props {
  initialServices?: Service[];
  initialContactInfo?: ContactInfoType[];
  initialSocialLinks?: SocialLinkType[];
}

export default function Contact({ initialServices, initialContactInfo, initialSocialLinks }: Props) {
  const { data: services, loading: servicesLoading } = useFetchData<Service>("/api/services", initialServices);
  const { data: contactInfo } = useFetchData<ContactInfoType>("/api/contact-info", initialContactInfo);
  const { data: dbSocialLinks } = useFetchData<SocialLinkType>("/api/social-links", initialSocialLinks);
  // Instagram y Facebook oficiales siempre; de la base, solo otras redes que el panel agregue.
  const extraSocialLinks = dbSocialLinks.filter((s) => !isOfficialNetwork(s.url));
  
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    service: "",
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

    const text = [
      "*Nueva solicitud de cotización - PROFUSO*",
      "",
      `*Nombre:* ${formData.name}`,
      `*Correo:* ${formData.email}`,
      formData.phone ? `*Teléfono:* ${formData.phone}` : null,
      formData.service ? `*Servicio de interés:* ${formData.service}` : null,
      "",
      "*Proyecto:*",
      formData.message,
    ]
      .filter((l) => l !== null)
      .join("\n");

    // Además del WhatsApp, queda registro por correo.
    const body = new FormData();
    body.append("name", formData.name);
    body.append("email", formData.email);
    body.append("service", formData.service);
    body.append(
      "message",
      formData.phone ? `${formData.message}\n\nTeléfono: ${formData.phone}` : formData.message,
    );
    await postWithTimeout("/api/contact", body);

    sendToWhatsApp(waWindow, text);
    showNotification("Te llevamos a WhatsApp para enviar tu solicitud a PROFUSO.", "success");
    setFormData({ name: "", email: "", phone: "", service: "", message: "" });
    setAccepted(false);
    setSubmitting(false);
  };

  return (
    <section id="contact" className="section" aria-label="Contacto y cotización">
      <div className="container vx-split">
        {/* Información */}
        <div data-animate>
          <h2>Cuéntanos tu proyecto</h2>
          <p className="lead">
            Proyectos industriales, urbanos y rurales en Huila, Caquetá y Putumayo. Completa el formulario y tu
            solicitud llega directo a nuestro WhatsApp.
          </p>

          {contactInfo.length > 0 && (
            <ul className="vx-info">
              {contactInfo.map((item, i) => (
                <li key={item._id ? item._id.toString() : i}>
                  <Icon icon={item.icon} width={20} height={20} aria-hidden="true" />
                  <div>
                    <small>{item.title}</small>
                    <span>{item.content}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="vx-social" aria-label="Redes sociales de PROFUSO">
            {SOCIAL_PROFILES.map((social) => (
              <a
                key={social.id}
                href={social.url}
                target="_blank"
                rel="noopener noreferrer me"
                title={`${social.name}: ${social.handle}`}
                aria-label={`${social.name} de PROFUSO (abre en una pestaña nueva)`}
              >
                <svg
                  viewBox="0 0 24 24"
                  width={20}
                  height={20}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: social.svg }}
                />
              </a>
            ))}
            {extraSocialLinks.map((social, i) => (
              <a
                key={social._id ? social._id.toString() : i}
                href={social.url}
                target="_blank"
                rel="noopener noreferrer"
                title={social.name}
                aria-label={social.name}
              >
                <Icon icon={social.icon} width={20} height={20} />
              </a>
            ))}
          </div>
        </div>

        {/* Formulario */}
        <form data-animate style={{ ["--d" as string]: "90ms" }} onSubmit={handleSubmit} className="vx-form">
          {notification.show && (
            <div
              role="status"
              className={`vx-notice ${notification.type === "success" ? "vx-notice--ok" : "vx-notice--err"}`}
            >
              {notification.message}
            </div>
          )}

          <div className="vx-form__row">
            <div className="field">
              <label htmlFor="name">Nombre</label>
              <input
                className="input"
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Tu nombre"
                required
                minLength={2}
                maxLength={100}
                autoComplete="name"
              />
            </div>
            <div className="field">
              <label htmlFor="email">Correo electrónico</label>
              <input
                className="input"
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="tu@email.com"
                required
                autoComplete="email"
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="phone">Teléfono / WhatsApp (opcional)</label>
            <input
              className="input"
              type="tel"
              id="phone"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              placeholder="320 123 4567"
              maxLength={20}
              autoComplete="tel"
            />
          </div>

          <div className="field">
            <label htmlFor="service">Servicio de interés</label>
            <select
              className="input"
              id="service"
              name="service"
              value={formData.service}
              onChange={handleChange}
              disabled={servicesLoading}
            >
              <option value="">{servicesLoading ? "Cargando servicios..." : "Selecciona un servicio"}</option>
              {services.map((service, index) => (
                <option key={index} value={service.title}>
                  {service.title}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="message">Mensaje</label>
            <textarea
              className="input"
              id="message"
              name="message"
              value={formData.message}
              onChange={handleChange}
              rows={4}
              placeholder="Cuéntanos sobre tu proyecto"
              required
              minLength={10}
              maxLength={1000}
            ></textarea>
            <span className="hint num">{formData.message.length}/1000</span>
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
            {submitting ? "Abriendo WhatsApp..." : "Enviar por WhatsApp"}
          </button>
        </form>
      </div>
    </section>
  );
}
