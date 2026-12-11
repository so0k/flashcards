import { createElement } from "react";
import {
  BookOpen,
  Bot,
  Brain,
  Cloud,
  Code,
  GraduationCap,
  Layers,
  Network,
  Server,
  Shield,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

// Deck icons are named in deck.yaml. Only this curated set ships (no all-icons map, to keep the
// bundle small); unknown names fall back to Layers. Add an import here when a deck needs a new one.
const ICONS = new Map<string, LucideIcon>([
  ["book-open", BookOpen],
  ["bot", Bot],
  ["brain", Brain],
  ["cloud", Cloud],
  ["code", Code],
  ["graduation-cap", GraduationCap],
  ["layers", Layers],
  ["network", Network],
  ["server", Server],
  ["shield", Shield],
]);

export function DeckIcon({ name, className }: { name: string; className?: string }) {
  return createElement(ICONS.get(name) ?? Layers, { "aria-hidden": true, className });
}
