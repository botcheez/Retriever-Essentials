import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Input from "../components/Input";
import Button from "../components/Button";
import { post } from "../api";
import AuthLayout from "../components/AuthLayout";
import { ArrowRight } from "lucide-react";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();
  const { login } = useAuth();

  //error/loading state
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  //
  async function handleSubmit(event) {
      event.preventDefault();

      setError("");
      setLoading(true);

      try {

          const data = await post("/auth/login", {
              email,
              password
          });

          login(data.user, data.token);

          navigate("/dashboard");

      }

      catch (err) {

          setError(err.message);

      }

      finally {

          setLoading(false);
      }
  }

  return (

      <AuthLayout>

          <span className="auth-eyebrow">
              YOUR WORKSPACE
          </span>

          <h1>Welcome back</h1>

          <p className="auth-description">
              Sign in to access your organization dashboard.
          </p>

          <form onSubmit={handleSubmit}>

              <Input
                  label="Email address"
                  type="email"
                  placeholder="you@umbc.edu"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
              />

              <Input
                  label="Password"
                  type="password"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
              />

              {/* Button Submit + button error state + loading state */}

              {error && (
                  <p className="form-error" role="alert">
                      {error}
                  </p>
              )}

              <Button
                  className="auth-submit"
                  type="submit"
                  disabled={loading}
              >

                  {loading ? "Signing in..." : "Sign in"}

                  {!loading && <ArrowRight size={18} />}

              </Button>

          </form>

          <p className="form-switch">

              New to the dashboard?{" "}

              <Link to="/register">
                  Create an account
              </Link>

          </p>

      </AuthLayout>
  );
}

export default Login;
