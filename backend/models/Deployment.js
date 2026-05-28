import mongoose from "mongoose";

const deploymentSchema = new mongoose.Schema(
  {
    clientName: String,
    domain: String,
    image: String,
    status: {
      type: String,
      enum: ["Pending", "Running", "Completed", "Failed"],
      default: "Pending",
    },
    logs: [String],
    error: String,
  },
  { timestamps: true }
);

export default mongoose.model("Deployment", deploymentSchema);