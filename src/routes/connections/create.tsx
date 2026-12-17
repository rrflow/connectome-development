import { createFileRoute } from "@tanstack/react-router";
import { CreateConnectionPage } from "~/features/create-connection/components/CreateConnectionPage";

export const Route = createFileRoute("/connections/create")({ component: CreateConnectionPage });
