import { Link } from 'react-router-dom';
export default function NotFound() {
  return (
    <div className="err-box">
      <div className="nf">404</div>
      <h2>This exit does not exist</h2>
      <p className="muted">The page you opened is not on the motorway map.</p>
      <Link to="/"><button>Back to home</button></Link>
    </div>
  );
}
