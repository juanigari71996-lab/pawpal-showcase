"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

type Pill = { l: number; t: number; r: number; b: number; radius: string; tone: string; dir: "left" | "right"; ready: boolean }

// glide: una pastilla que se desliza a la pestaña activa (el borde de adelante sale primero)
function TabsList({
  className,
  glide = false,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & { glide?: boolean }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [pill, setPill] = React.useState<Pill | null>(null)

  React.useLayoutEffect(() => {
    if (!glide) return
    const list = ref.current
    if (!list) return
    const update = () => {
      const active = list.querySelector<HTMLElement>('[role="tab"][data-state="active"]')
      if (!active) { setPill(null); return }
      const l = active.offsetLeft
      const t = active.offsetTop
      const r = list.clientWidth - l - active.offsetWidth
      const b = list.clientHeight - t - active.offsetHeight
      const radius = getComputedStyle(active).borderRadius
      const tone = active.dataset.pill ?? "default"
      setPill((prev) => {
        if (prev && prev.l === l && prev.t === t && prev.r === r && prev.b === b && prev.radius === radius && prev.tone === tone) return prev
        return { l, t, r, b, radius, tone, dir: prev && l < prev.l ? "left" : "right", ready: !!prev }
      })
    }
    update()
    const mo = new MutationObserver(update)
    mo.observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"], characterData: true })
    const ro = new ResizeObserver(update)
    ro.observe(list)
    return () => { mo.disconnect(); ro.disconnect() }
  }, [glide])

  return (
    <TabsPrimitive.List
      ref={ref}
      data-slot="tabs-list"
      className={cn(
        "bg-muted text-muted-foreground inline-flex h-9 w-fit items-center justify-center rounded-lg p-[3px]",
        // relative desde el primer render: las medidas de la pastilla se toman contra esta lista
        glide && "relative isolate [&>[role=tab]]:relative [&>[role=tab]]:z-[1]",
        glide && pill && "[&>[role=tab][data-state=active]]:bg-transparent! [&>[role=tab][data-state=active]]:shadow-none!",
        className
      )}
      {...props}
    >
      {glide && pill && (
        <span
          aria-hidden="true"
          className="pp-tab-pill"
          data-dir={pill.dir}
          data-ready={pill.ready}
          data-tone={pill.tone}
          style={{ left: pill.l, top: pill.t, right: pill.r, bottom: pill.b, borderRadius: pill.radius }}
        />
      )}
      {children}
    </TabsPrimitive.List>
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "data-[state=active]:bg-background dark:data-[state=active]:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:outline-ring dark:data-[state=active]:border-input dark:data-[state=active]:bg-input/30 text-foreground dark:text-muted-foreground inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap transition-[color,box-shadow] focus-visible:ring-[3px] focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:shadow-sm [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
