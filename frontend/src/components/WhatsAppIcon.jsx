export default function WhatsAppIcon({ className = "wa-icon" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5Z" />
      <path d="M9 8.5c.3-.5.6-.5.9-.2l.9 1c.2.2.2.5 0 .7l-.5.5c.5 1 1.3 1.8 2.4 2.4l.5-.5c.2-.2.5-.2.7 0l1 .9c.3.3.3.6-.2.9-.5.4-1.2.5-1.8.3-2.2-.8-4-2.6-4.8-4.8-.2-.6-.1-1.3.3-1.8Z" />
    </svg>
  );
}
