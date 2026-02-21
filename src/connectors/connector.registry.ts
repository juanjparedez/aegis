import type { IConnector } from "./connector.interface.js";
import type { ConnectorType } from "../db/connector-store.interface.js";
import { SlackConnector } from "./slack.connector.js";
import { JiraConnector } from "./jira.connector.js";
import { AsanaConnector } from "./asana.connector.js";

const connectors = new Map<ConnectorType, IConnector>([
    ["slack", new SlackConnector()],
    ["jira", new JiraConnector()],
    ["asana", new AsanaConnector()],
]);

export function getConnector(type: ConnectorType): IConnector | undefined {
    return connectors.get(type);
}

export function getSupportedTypes(): ConnectorType[] {
    return [...connectors.keys()];
}
