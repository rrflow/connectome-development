import { createFileRoute } from "@tanstack/react-router";
import { CreateConnectionPage } from "~/features/workspace/create-connection/components/CreateConnectionPage";

export const Route = createFileRoute("/connections/create")({ component: CreateConnectionPage });
