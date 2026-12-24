import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardDescription } from "@/components/ui/card";

export function EmptyState({
  title,
  description,
  actionLabel,
  href
}: {
  title: string;
  description: string;
  actionLabel?: string;
  href?: React.ComponentProps<typeof ButtonLink>["href"];
}) {
  return (
    <Card className="border-dashed bg-muted/35">
      <CardContent className="flex flex-col items-start gap-3 p-6">
        <p className="font-semibold tracking-tight">{title}</p>
        <CardDescription>{description}</CardDescription>
        {actionLabel && href ? <ButtonLink href={href}>{actionLabel}</ButtonLink> : null}
      </CardContent>
    </Card>
  );
}
