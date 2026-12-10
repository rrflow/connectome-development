import type { Extension, StateEffectType } from "@codemirror/state";
import { ViewPlugin } from "@codemirror/view";
import type { StoreApi, UseBoundStore } from "zustand";
import { watchStore } from "~/shared/util/config/config";
