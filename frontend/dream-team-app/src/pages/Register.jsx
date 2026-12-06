import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
// import { useAuth } from "../context/AuthContext";
import { post } from "../api";

import Input from "../components/Input";
import Button from "../components/Button";
import AuthLayout from "../components/AuthLayout";
import { ArrowRight, ShieldCheck } from "lucide-react";

function Register() {

  const navigate = useNavigate();
  // const { login } = useAuth();

  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    organization: "",
    password: "",
    confirmPassword: "",
  });

  const [error, setError] = useState("");

  // One handler for all inputs: each input's "name" says which field to update.
  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  //handle submit function
  async function handleSubmit(e) {
      e.preventDefault();

      if (form.password.length < 9) {
          setError("Password must be at least 9 characters.");
          return;
      }

      if (form.password !== form.confirmPassword) {
          setError("Passwords do not match.");
          return;
      }

      setError("");
      setLoading(true);

      try {

        // Register the account and request organization membership
        const data = await post("/auth/register", {
            firstName: form.firstName,
            lastName: form.lastName,
            email: form.email,
            phone: form.phone,
            organization: form.organization,
            password: form.password,
        });

        // New accounts must be approved before they can log in
        window.alert(data.message);

        navigate("/login");

      }

      catch (err) {

          setError(err.message);

      }

      finally {

          setLoading(false);
      }
  }

  return (

      <AuthLayout register>

          <span className="auth-eyebrow">
              JOIN YOUR ORGANIZATION
          </span>

          <h1>Create your account</h1>

          <p className="auth-description">
              Request access to your organization's workspace.
          </p>

          {/* MEMBERSHIP APPROVAL NOTICE */}

          <div className="auth-notice">

              <ShieldCheck size={21} />

              <div>

                  <strong>Membership approval required</strong>

                  An authorized manager must approve your membership
                  before you can access the dashboard.

              </div>

          </div>

          <form onSubmit={handleSubmit}>

              {/* Personal account information */}

              <div className="auth-form-row">

                  <Input
                      label="First name"
                      type="text"
                      name="firstName"
                      placeholder="First name"
                      autoComplete="given-name"
                      value={form.firstName}
                      onChange={handleChange}
                      required
                  />

                  <Input
                      label="Last name"
                      type="text"
                      name="lastName"
                      placeholder="Last name"
                      autoComplete="family-name"
                      value={form.lastName}
                      onChange={handleChange}
                      required
                  />

              </div>

              <div className="auth-form-row">

                  <Input
                      label="Email address"
                      type="email"
                      name="email"
                      placeholder="you@umbc.edu"
                      autoComplete="email"
                      value={form.email}
                      onChange={handleChange}
                      required
                  />

                  <Input
                      label="Phone number"
                      type="tel"
                      name="phone"
                      placeholder="Phone number"
                      autoComplete="tel"
                      value={form.phone}
                      onChange={handleChange}
                      required
                  />

              </div>

              <Input
                  label="Organization"
                  type="text"
                  name="organization"
                  placeholder="Enter your organization's name"
                  autoComplete="organization"
                  value={form.organization}
                  onChange={handleChange}
                  required
              />

              <div className="auth-form-row">

                  <Input
                      label="Password"
                      type="password"
                      name="password"
                      placeholder="Create password"
                      autoComplete="new-password"
                      value={form.password}
                      onChange={handleChange}
                      required
                  />

                  <Input
                      label="Confirm password"
                      type="password"
                      name="confirmPassword"
                      placeholder="Confirm password"
                      autoComplete="new-password"
                      value={form.confirmPassword}
                      onChange={handleChange}
                      required
                  />

              </div>

              <p className="auth-password-hint">
                  Password must contain at least 9 characters.
              </p>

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

                  {loading ? "Creating account..." : "Request access"}

                  {!loading && <ArrowRight size={18} />}

              </Button>

          </form>

          <p className="form-switch">

              Already have an account?{" "}

              <Link to="/login">
                  Sign in
              </Link>

          </p>

      </AuthLayout>
  );
}

export default Register;
