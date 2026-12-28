// little animated road along the bottom edge of the navbar (styles in motion.css)
const MiniCar = ({ color }) => (
  <svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true">
    <rect x="1" y="6" width="32" height="6" rx="3" fill={color} />
    <path d="M8 6 L12 1 H23 L27 6 Z" fill={color} />
    <path d="M13 6 L15 2.5 H18 V6 Z M19.5 6 V2.5 H22 L24.5 6 Z" fill="#cfe6f5" />
    <circle cx="9" cy="12.5" r="3" fill="#111" /><circle cx="25" cy="12.5" r="3" fill="#111" />
    <circle className="nwheel" cx="9" cy="12.5" r="1.4" fill="#9aa5b8" /><circle className="nwheel" cx="25" cy="12.5" r="1.4" fill="#9aa5b8" />
  </svg>
);

export default function NavRoad() {
  return (
    <div className="navroad" aria-hidden="true">
      <div className="navroad-line" />
      <span className="navcar a"><MiniCar color="#f5b544" /></span>
      <span className="navcar b"><MiniCar color="#3b82f6" /></span>
      <span className="navcar c"><MiniCar color="#2ecc71" /></span>
    </div>
  );
}
