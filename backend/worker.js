import dotenv from "dotenv";
import mongoose from "mongoose";
import { Worker } from "bullmq";

import Deployment from "./models/Deployment.js";

import {
  SSMClient,
  SendCommandCommand,
  GetCommandInvocationCommand,
} from "@aws-sdk/client-ssm";

import {
  LambdaClient,
  InvokeCommand,
} from "@aws-sdk/client-lambda";

dotenv.config();

await mongoose.connect(process.env.MONGO_URI);

const ssm = new SSMClient({
  region: process.env.AWS_REGION,
});

const lambda = new LambdaClient({
  region: process.env.AWS_REGION,
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function addLog(deployment, message) {
  deployment.logs.push(message);
  await deployment.save();

  console.log(message);
}

async function deployDockerContainer(deployment) {
  const containerName = deployment.clientName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "-");

  const dockerCommand = `
docker pull ${deployment.image}

docker rm -f ${containerName} || true

docker run -d \
--name ${containerName} \
-p 8080:80 \
${deployment.image}
`;

  await addLog(
    deployment,
    "Sending Docker deployment command to EC2"
  );

  const response = await ssm.send(
    new SendCommandCommand({
      InstanceIds: [process.env.EC2_INSTANCE_ID],

      DocumentName: "AWS-RunShellScript",

      Parameters: {
        commands: [dockerCommand],
      },
    })
  );

  const commandId = response.Command.CommandId;

  await addLog(
    deployment,
    `SSM command sent successfully: ${commandId}`
  );

  let commandResult = null;

  for (let i = 0; i < 15; i++) {
    await sleep(3000);

    try {
      const result = await ssm.send(
        new GetCommandInvocationCommand({
          CommandId: commandId,
          InstanceId: process.env.EC2_INSTANCE_ID,
        })
      );

      await addLog(
        deployment,
        `EC2 command status: ${result.Status}`
      );

      if (
        result.Status === "Success" ||
        result.Status === "Failed" ||
        result.Status === "Cancelled" ||
        result.Status === "TimedOut"
      ) {
        commandResult = result;
        break;
      }
    } catch (error) {
      await addLog(
        deployment,
        "Waiting for EC2 command result..."
      );
    }
  }

  if (!commandResult) {
    throw new Error("EC2 deployment timeout");
  }

  if (commandResult.Status !== "Success") {
    throw new Error(
      commandResult.StandardErrorContent ||
      "Docker deployment failed"
    );
  }

  await addLog(
    deployment,
    "Docker container deployed successfully on EC2"
  );
}

async function invokePostDeploymentLambda(deployment) {
  await addLog(
    deployment,
    "Invoking AWS Lambda post-deployment function"
  );

  const payload = {
    deploymentId: deployment._id.toString(),
    clientName: deployment.clientName,
    domain: deployment.domain,
    image: deployment.image,
  };

  const response = await lambda.send(
    new InvokeCommand({
      FunctionName: process.env.POST_DEPLOY_LAMBDA,

      Payload: Buffer.from(
        JSON.stringify(payload)
      ),
    })
  );

  if (response.FunctionError) {
    throw new Error("Lambda execution failed");
  }

  await addLog(
    deployment,
    "AWS Lambda invoked successfully"
  );
}

new Worker(
  "deployments",

  async (job) => {
    const { deploymentId } = job.data;

    const deployment = await Deployment.findById(
      deploymentId
    );

    if (!deployment) {
      throw new Error("Deployment not found");
    }

    try {
      deployment.status = "Running";

      deployment.logs.push(
        "Worker started REAL deployment"
      );

      await deployment.save();

      await deployDockerContainer(deployment);

      await invokePostDeploymentLambda(deployment);

      deployment.status = "Completed";

      deployment.logs.push(
        "Real deployment completed successfully"
      );

      await deployment.save();
    } catch (error) {
      deployment.status = "Failed";

      deployment.error = error.message;

      deployment.logs.push(
        `Deployment failed: ${error.message}`
      );

      await deployment.save();

      console.error(error);

      throw error;
    }
  },

  {
    connection: {
      host: process.env.REDIS_HOST || "127.0.0.1",

      port: process.env.REDIS_PORT || 6379,
    },
  }
);

console.log("Real deployment worker running...");