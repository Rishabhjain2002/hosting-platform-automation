import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Deployment from "./models/Deployment.js";
import { deployQueue } from "./queue.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

await mongoose.connect(process.env.MONGO_URI);

app.post("/api/deploy", async (req, res) => {
  try {
    const { clientName, domain, image } = req.body;

    if (!clientName || !domain || !image) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const deployment = await Deployment.create({
      clientName,
      domain,
      image,
      status: "Pending",
      logs: ["Deployment request created"],
    });

    await deployQueue.add("deploy-client", {
      deploymentId: deployment._id.toString(),
    });

    res.status(200).json({
      message: "Deployment queued",
      id: deployment._id,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/api/status/:id", async (req, res) => {
  const deployment = await Deployment.findById(req.params.id);

  if (!deployment) {
    return res.status(404).json({ message: "Deployment not found" });
  }

  res.json(deployment);
});

app.get("/api/deployments", async (req, res) => {
  const deployments = await Deployment.find().sort({ createdAt: -1 });
  res.json(deployments);
});

app.listen(process.env.PORT, () => {
  console.log(`Backend running on port ${process.env.PORT}`);
});