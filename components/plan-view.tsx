import type { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { aiDailyPlanOutputSchema, aiStudyPlanOutputSchema, type aiTaskSchema, type aiTimeBlockSchema } from "@/types/ai";

type Task = z.infer<typeof aiTaskSchema>;
type TimeBlock = z.infer<typeof aiTimeBlockSchema>;

function parsePlan(json: string) {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }

  const study = aiStudyPlanOutputSchema.safeParse(data);
  if (study.success) {
    const { summary, schedule, priorities, risks, recovery_tips } = study.data;
    return {
      headline: summary,
      schedule,
      tasks: [{ title: "Priorities", items: priorities }],
      lists: [{ title: "Risks", items: risks }, { title: "Recovery tips", items: recovery_tips }]
    };
  }

  const daily = aiDailyPlanOutputSchema.safeParse(data);
  if (daily.success) {
    const { headline, agenda, must_do, stretch } = daily.data;
    return {
      headline,
      schedule: agenda,
      tasks: [{ title: "Must do", items: must_do }, { title: "If there is time", items: stretch }],
      lists: []
    };
  }

  return null;
}

function Heading({ children }: { children: string }) {
  return <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">{children}</h3>;
}

function Schedule({ blocks }: { blocks: TimeBlock[] }) {
  if (!blocks.length) return null;
  return (
    <section className="space-y-2">
      <Heading>Schedule</Heading>
      <ol className="space-y-2">
        {blocks.map((block, index) => (
          <li key={index} className="grid gap-1 rounded-xl border border-border/70 p-3 text-sm sm:grid-cols-[8.5rem_1fr] sm:gap-3">
            <span className="font-medium tabular-nums">{block.start} - {block.end}</span>
            <span>
              <span className="font-medium">{block.focus}</span>
              <span className="mt-0.5 block text-muted-foreground">{block.action}</span>
              {block.breaks ? <span className="mt-0.5 block text-muted-foreground">Break: {block.breaks}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Tasks({ title, items }: { title: string; items: Task[] }) {
  if (!items.length) return null;
  return (
    <section className="space-y-2">
      <Heading>{title}</Heading>
      <ul className="space-y-2">
        {items.map((task, index) => (
          <li key={index} className="rounded-xl border border-border/70 p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{task.title}</span>
              {task.subject ? <Badge tone="secondary">{task.subject}</Badge> : null}
              <Badge tone="secondary">{task.duration_minutes} min</Badge>
              {task.due_hint ? <Badge tone="warning">{task.due_hint}</Badge> : null}
            </div>
            <p className="mt-1 text-muted-foreground">{task.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Shows a stored plan, or its raw text if it was saved in a format this version cannot read. */
export function PlanView({ json }: { json: string }) {
  const plan = parsePlan(json);
  if (!plan) {
    return <pre className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{json}</pre>;
  }

  return (
    <div className="space-y-5 text-foreground">
      <p className="text-sm">{plan.headline}</p>
      <Schedule blocks={plan.schedule} />
      {plan.tasks.map((group) => <Tasks key={group.title} {...group} />)}
      {plan.lists.filter((group) => group.items.length).map((group) => (
        <section key={group.title} className="space-y-2">
          <Heading>{group.title}</Heading>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {group.items.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}
