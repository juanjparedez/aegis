import { validateAndPrepare, type BriefingRequest } from "./core/orchestrator.js";
import { DataSensitivity } from "./router/router.js";
import { ThreatLevel } from "./sanitizer/sanitizer.js";
import { SlackIngestion, createSlackAPI } from "./integrations/slack.js";
import { validateResponse, ResponseThreatLevel } from "./validator/validator.js";

interface ParsedArgs {
  llm: string;
  message: string;
  sensitivity: DataSensitivity;
  slack: boolean;
  slackChannels: string[];
}

function parseArgs(args: string[]): ParsedArgs {
  let llm = "claude";
  let sensitivity = DataSensitivity.WORK;
  let slack = false;
  let slackChannels: string[] = [];
  const rest: string[] = [];

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--llm" && args[i + 1]) {
      llm = args[++i];
    } else if (args[i] === "--sensitivity" && args[i + 1]) {
      sensitivity = args[++i] as DataSensitivity;
    } else if (args[i] === "--slack") {
      slack = true;
    } else if (args[i] === "--slack-channels" && args[i + 1]) {
      slackChannels = args[++i].split(",");
    } else {
      rest.push(args[i]);
    }
  }

  return { llm, message: rest.join(" ") || "buenos días", sensitivity, slack, slackChannels };
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));

  const req: BriefingRequest = {
    llm: parsed.llm,
    message: parsed.message,
    sensitivity: parsed.sensitivity,
    slack: parsed.slack,
    slackChannels: parsed.slackChannels,
  };

  const result = validateAndPrepare(req);

  if ("error" in result) {
    console.error(`⛔ AEGIS [${result.error.code}]: ${result.error.message}`);
    if (result.allowedLLMs && result.allowedLLMs.length > 0) {
      console.error(`   LLMs permitidos: ${result.allowedLLMs.join(", ")}`);
    }
    process.exit(1);
  }

  for (const warning of result.warnings) {
    console.warn(`⚠️  AEGIS: ${warning}`);
    console.warn();
  }

  // Slack: fetch y sanitizar datos externos
  let slackContext = "";
  if (parsed.slack) {
    const slackToken = process.env.SLACK_BOT_TOKEN;
    if (!slackToken) {
      console.error("Error: SLACK_BOT_TOKEN no está definida.");
      console.error("Configurala con: export SLACK_BOT_TOKEN=xoxb-tu-token");
      process.exit(1);
    }

    const channels = parsed.slackChannels.length > 0 ? parsed.slackChannels : ["general"];
    const slackAPI = createSlackAPI(slackToken);
    const ingestion = new SlackIngestion(slackAPI, channels);

    console.log("⏳ Consultando Slack...");
    const slackDigest = await ingestion.fetchSanitizedDigest();

    if (slackDigest.maxThreatLevel >= ThreatLevel.HIGH) {
      console.warn("⚠️  AEGIS: Contenido potencialmente malicioso detectado en Slack.");
      console.warn("   El dato fue aislado. Amenazas:", slackDigest.threats.map((t) => t.category).join(", "));
      console.warn("   Procediendo sin datos de Slack.\n");
    } else if (slackDigest.wrapped) {
      slackContext = slackDigest.wrapped;
      const count = slackDigest.digest.mentions.length + slackDigest.digest.directMessages.length;
      console.log(`✓  ${count} mensaje(s) de Slack cargados.\n`);
    }
  }

  const adapter = result.createAdapter();

  console.log("─".repeat(50));
  console.log(`  AEGIS — Briefing [${adapter.name}]`);
  console.log("─".repeat(50));
  console.log();

  const userContent = slackContext
    ? `${result.sanitizedContent}\n\n${slackContext}`
    : result.sanitizedContent;

  let fullResponse = "";
  await adapter.stream(
    {
      systemPrompt: result.systemPrompt,
      messages: [{ role: "user", content: userContent }],
    },
    (token) => {
      process.stdout.write(token);
      fullResponse += token;
    },
  );

  // Validate response after streaming
  const responseValidation = validateResponse(fullResponse);
  if (responseValidation.threatLevel >= ResponseThreatLevel.HIGH) {
    console.warn(`\n\n⚠️  AEGIS Response Validator: ${responseValidation.threats.map((t) => t.category).join(", ")}`);
  }

  console.log("\n");
  console.log("─".repeat(50));
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
