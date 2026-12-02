import { Link } from 'react-router-dom';

export default function WelcomePage() {
  return (
    <div id="welcomePage">
      <h1>Welcome to TripPlanner</h1>
      <Link to="/login">
        <button type="button">Log In</button>
      </Link>
      <br />
      <Link to="/signup">
        <button type="button">Sign Up</button>
      </Link>
    </div>
  );
}
