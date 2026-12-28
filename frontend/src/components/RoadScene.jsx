// Pure SVG + CSS 2D animation (styles in motion.css): moving road, cars both ways,
// a toll gate whose barrier lifts, a patrol car with a flashing siren.
function Car({ x = 0, y, color, roof = '#0f1b2d', flip = false }) {
  return (
    <g transform={`translate(${x} ${y})${flip ? ' scale(-1 1) translate(-150 0)' : ''}`}>
      <rect x="0" y="22" width="150" height="34" rx="12" fill={color} />
      <path d="M30 24 L48 4 H100 L124 24 Z" fill={color} />
      <path d="M44 24 L56 9 H78 V24 Z M84 24 V9 H98 L114 24 Z" fill="#cfe6f5" opacity=".9" />
      <rect x="0" y="22" width="150" height="6" fill={roof} opacity=".25" />
      <circle cx="32" cy="58" r="13" fill="#111" /><circle cx="118" cy="58" r="13" fill="#111" />
      <g className="wheel"><circle cx="32" cy="58" r="6" fill="#9aa5b8" /><rect x="31" y="50" width="2" height="16" fill="#555" /></g>
      <g className="wheel"><circle cx="118" cy="58" r="6" fill="#9aa5b8" /><rect x="117" y="50" width="2" height="16" fill="#555" /></g>
      <rect x="144" y="30" width="8" height="8" rx="2" fill="#ffe08a" />
    </g>
  );
}

export default function RoadScene() {
  return (
    <svg className="scene" viewBox="0 0 1200 380" preserveAspectRatio="xMidYMax slice" role="img"
         aria-label="Animated motorway with cars, a toll gate and a patrol car">
      <g className="stars" fill="#fff">
        {[[80,40],[210,90],[340,30],[470,70],[640,36],[760,100],[900,48],[1040,84],[1150,28]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="1.8" />))}
      </g>
      <circle cx="1020" cy="70" r="30" fill="#f5e6b3" opacity=".9" />
      <g className="cloud" opacity=".18" fill="#fff"><ellipse cx="0" cy="70" rx="70" ry="16" /><ellipse cx="40" cy="58" rx="40" ry="16" /></g>
      <g className="cloud c2" opacity=".14" fill="#fff"><ellipse cx="0" cy="120" rx="90" ry="18" /><ellipse cx="50" cy="106" rx="46" ry="18" /></g>

      <g className="hills">
        <path d="M-300 230 Q-150 150 0 230 T300 230 T600 230 T900 230 T1200 230 T1500 230 V300 H-300Z" fill="#12233f" />
        <path d="M-300 250 Q-170 190 -20 250 T280 250 T580 250 T880 250 T1180 250 T1480 250 V300 H-300Z" fill="#0d1b30" />
      </g>

      {/* road */}
      <rect x="0" y="262" width="1200" height="118" fill="#1b2434" />
      <rect x="0" y="262" width="1200" height="5" fill="#f5b544" />
      <rect x="0" y="374" width="1200" height="6" fill="#f5b544" opacity=".7" />
      <g className="dashes" fill="#e8edf5">
        {Array.from({ length: 16 }).map((_, i) => <rect key={i} x={i * 120} y="318" width="60" height="5" rx="2" />)}
      </g>

      {/* cars right-bound (upper lane) and left-bound (lower lane) */}
      <g className="car-r" style={{ '--t': '9s', '--dl': '0s' }}><Car y={236} color="#3b6fd4" /></g>
      <g className="car-l" style={{ '--t': '12s', '--dl': '-6s' }}><Car y={300} color="#2e9e5b" flip /></g>
      <g className="car-l" style={{ '--t': '10s', '--dl': '-2s' }}><Car y={300} color="#c0392b" flip /></g>
      <g className="car-l" style={{ '--t': '14s', '--dl': '-8s' }}><Car y={300} color="#f5b544" flip /></g>

      {/* patrol car */}
      <g className="car-r" style={{ '--t': '9s', '--dl': '-4.5s' }}>
        <Car y={236} color="#f1f3f7" />
        <rect x="56" y="232" width="20" height="8" rx="2" className="siren-a" fill="#e74c3c" />
        <rect x="76" y="232" width="20" height="8" rx="2" className="siren-b" fill="#3b82f6" />
      </g>

      {/* toll gate over the upper lane */}
      <g>
        <rect x="548" y="150" width="14" height="116" fill="#d7dde8" />
        <rect x="548" y="150" width="14" height="10" fill="#f5b544" />
        <rect x="470" y="130" width="262" height="30" rx="6" fill="#0f1b2d" stroke="#f5b544" strokeWidth="2" />
        <text x="601" y="151" textAnchor="middle" fill="#f5b544" fontSize="15" fontWeight="700" fontFamily="Inter, sans-serif">M-TAG TOLL PLAZA</text>
        <rect x="716" y="150" width="14" height="116" fill="#d7dde8" />
        <circle className="gatelight" cx="555" cy="172" r="6" fill="#e74c3c" />
        <g transform="translate(562 258)">
          <rect className="arm" x="0" y="-5" width="140" height="8" rx="3" fill="#f5b544" />
        </g>
      </g>
    </svg>
  );
}
