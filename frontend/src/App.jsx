import { useEffect, useState } from "react";
import "./App.css";

const API_URL = "http://localhost:5000";

function App() {
  const [form, setForm] = useState({
    clientName: "",
    domain: "",
    image: "nginx:latest",
  });

  const [deploymentId, setDeploymentId] = useState(null);
  const [deployment, setDeployment] = useState(null);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleDeploy = async (e) => {
    e.preventDefault();

    const res = await fetch(`${API_URL}/api/deploy`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(form),
    });

    const data = await res.json();

    setDeploymentId(data.id);
  };

  useEffect(() => {
    if (!deploymentId) return;

    const interval = setInterval(async () => {
      const res = await fetch(
        `${API_URL}/api/status/${deploymentId}`
      );

      const data = await res.json();

      setDeployment(data);

      if (
        data.status === "Completed" ||
        data.status === "Failed"
      ) {
        clearInterval(interval);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [deploymentId]);

  return (
    <div className="container">
      <h1>Hosting Control Panel</h1>

      <form onSubmit={handleDeploy} className="card">
        <input
          name="clientName"
          placeholder="Client Name"
          value={form.clientName}
          onChange={handleChange}
        />

        <input
          name="domain"
          placeholder="Domain"
          value={form.domain}
          onChange={handleChange}
        />

        <input
          name="image"
          placeholder="Docker Image"
          value={form.image}
          onChange={handleChange}
        />

        <button type="submit">Deploy</button>
      </form>

      {deployment && (
        <div className="card">
          <h2>Status: {deployment.status}</h2>

          <h3>Logs</h3>

          <ul>
            {deployment.logs.map((log, index) => (
              <li key={index}>{log}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default App;