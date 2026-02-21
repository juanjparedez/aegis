import { Module } from "@nestjs/common";
import { DbModule } from "../../db/db.module.js";
import { ConnectorController } from "./connector.controller.js";
import { ConnectorService } from "./connector.service.js";

@Module({
    imports: [DbModule],
    controllers: [ConnectorController],
    providers: [ConnectorService],
    exports: [ConnectorService],
})
export class ConnectorModule {}
