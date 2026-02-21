
import "reflect-metadata";
import * as fs from "fs";
import * as path from "path";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./src/server/app.module.js";
import { FileSystemController } from "./src/server/filesystem/filesystem.controller.js";
import { FileSystemService } from "./src/server/filesystem/filesystem.service.js";

// Manually load .env
const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, "utf-8");
    envConfig.split("\n").forEach(line => {
        const [key, value] = line.split("=");
        if (key && value) {
            process.env[key.trim()] = value.trim();
        }
    });
    console.log("Loaded .env file");
} else {
    console.warn("No .env file found");
}

async function bootstrap() {
    try {
        console.log("Bootstrapping application context...");
        const app = await NestFactory.createApplicationContext(AppModule);
        console.log("Application context created.");

        const controller = app.get(FileSystemController);
        const service = app.get(FileSystemService);

        console.log("Controller obtained.");

        // Check if service is inside controller
        console.log("Checking dependencies...");
        const injectedService = (controller as any).fsService;

        if (!injectedService) {
            console.error("❌ FAILURE: fsService is undefined in controller!");
            process.exit(1);
        } else {
            console.log("✅ SUCCESS: FileSystemService was correctly injected into FileSystemController.");
            console.log("Service instance:", injectedService);
        }

        await app.close();
    } catch (err) {
        console.error("❌ Bootstrap error:", err);
        process.exit(1);
    }
}

bootstrap();
