import { Module } from "@nestjs/common";
import { TerminalService } from "./terminal.service.js";
import { TerminalGateway } from "./terminal.gateway.js";

@Module({
  providers: [TerminalService, TerminalGateway],
  exports: [TerminalService],
})
export class TerminalModule {}
