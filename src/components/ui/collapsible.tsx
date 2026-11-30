"use client";

import * as CollapsiblePrimitive from "@radix-ui/react-collapsible";
import * as React from "react";
import { useDisclosureGroup } from "./disclosure-group";

function Collapsible(props: React.ComponentProps<typeof CollapsiblePrimitive.Root>) {
  const groupOpen = useDisclosureGroup();
  React.useEffect(() => { if (groupOpen !== null) props.onOpenChange?.(groupOpen); }, [groupOpen, props.onOpenChange]);
  return <CollapsiblePrimitive.Root {...props} />;
}

const CollapsibleTrigger = CollapsiblePrimitive.CollapsibleTrigger;

const CollapsibleContent = CollapsiblePrimitive.CollapsibleContent;

export { Collapsible, CollapsibleTrigger, CollapsibleContent };
