import { useState } from "react";
import { Icon } from "@iconify/react";
import { useFetchData } from "@lib/hooks/useFetchData";
import type { Service, ContactInfo as ContactInfoType, SocialLink as SocialLinkType } from "@lib/models";

export default function Contact() {
  const { data: services, loading: servicesLoading } = useFetchData<Service>("/api/services");
  const { data: contactInfo } = useFetchData<ContactInfoType>("/api/contact-info");
  const { data: socialLinks } = useFetchData<SocialLinkType>("/api/social-links");
  
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    service: "",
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
      formDataToSend.append("service", formData.service);
      formDataToSend.append("message", formData.message);

      const res = await fetch("/api/contact", {
        method: "POST",
        body: formDataToSend,
      });

      const result = await res.json();

      if (result.success) {
        showNotification(result.message, "success");
        setFormData({ name: "", email: "", service: "", message: "" });
      } else {
        showNotification(result.message, "error");
      }
    } catch (error) {
      showNotification(
        "Error al enviar el mensaje. Por favor intenta nuevamente.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="contact" className="section" aria-label="Contacto y cotización">
      <div className="container vx-split">
        {/* Información */}
        <div data-animate>
          <h2>Cuéntanos tu proyecto</h2>
          <p className="lead">
            Soluciones integrales para proyectos industriales, urbanos y rurales. Escríbenos y te enviamos una
            cotización.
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

          {socialLinks.length > 0 && (
            <div className="vx-social">
              {socialLinks.map((social, i) => (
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
          )}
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

          <button type="submit" disabled={submitting} className="btn">
            {submitting ? "Enviando..." : "Solicitar cotización"}
          </button>
        </form>
      </div>
    </section>
  );
}
