import { Fragment, type ReactNode } from "react";
import type { HeaderModel, TypeMarker as TypeModel } from "../../detailsProtocol.ts";
import type { TypeInfo } from "../types.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Badge } from "../Badge/Badge.tsx";
import { Breadcrumb } from "../Breadcrumb/Breadcrumb.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import s from "./DetailsHeader.module.css";

/** The theme's colour and a filled circle stand in for what the process did not give. */
const typeInfo = (t: TypeModel): TypeInfo => ({
  name: t.name,
  color: t.color ?? "var(--fg-muted)",
  icon: t.icon ?? "",
});

export interface DetailsHeaderProps {
  header: HeaderModel;
  /** A click on the parent: the page posts `open` with this id. */
  onOpen?: (id: number) => void;
  /** "See in Azure DevOps": the page posts `openWeb`. */
  onOpenWeb?: () => void;
  /** A design link: the page posts `openLink` with its url. */
  onOpenLink?: (url: string) => void;
  /** The action buttons (013 FR-001): on the type line after See in Azure DevOps, same gap, wrapping with the line. */
  actions?: ReactNode;
}

/** The top of the details page: parent, type and id, title, then who, iteration, area, badges, tags and design links. */
export function DetailsHeader({
  header,
  onOpen,
  onOpenWeb,
  onOpenLink,
  actions,
}: DetailsHeaderProps) {
  const { breadcrumb, type, id, title, badges, tags, area, iteration, assignee, designLinks } =
    header;

  const groups: ReactNode[] = [
    <Fragment key="who">
      {assignee ? <Avatar name={assignee.name} person={assignee.personKey} size="sm" /> : null}
      <span className={assignee ? s.who : s.meta}>{assignee ? assignee.name : "Unassigned"}</span>
    </Fragment>,
  ];
  if (iteration || area)
    groups.push(
      <Fragment key="place">
        {iteration ? (
          <Hint text={`Iteration: ${iteration.path}`}>
            <span className={s.place} tabIndex={0}>
              <Badge tone={iteration.current ? "accent" : "neutral"} icon="calendar">
                {iteration.name}
              </Badge>
            </span>
          </Hint>
        ) : null}
        {area ? (
          <Hint text={`Area: ${area.path}`}>
            <span className={s.area} tabIndex={0}>
              <Glyph name="folder" size={12} />
              {area.name}
            </span>
          </Hint>
        ) : null}
      </Fragment>,
    );
  if (badges.length > 0 || tags.length > 0)
    groups.push(
      <Fragment key="facts">
        {badges.map((b) => (
          <Badge key={b.label} tone="neutral">
            {b.label} {b.value}
          </Badge>
        ))}
        {tags.map((t) => (
          <span key={t} className={s.tag}>
            {t}
          </span>
        ))}
      </Fragment>,
    );
  if (designLinks.length > 0)
    groups.push(
      <Fragment key="links">
        {designLinks.map((l) => (
          <a
            key={l.url}
            className={s.link}
            href={l.url}
            title={l.url}
            onClick={(e) => {
              e.preventDefault();
              onOpenLink?.(l.url);
            }}
          >
            <Glyph name="link" size={12} />
            {l.label}
          </a>
        ))}
      </Fragment>,
    );

  return (
    <header
      className={s.root}
      data-id={id}
      data-level={header.menuLevel}
      data-type-name={type.name}
    >
      {breadcrumb.length > 0 ? (
        <Breadcrumb
          items={breadcrumb.map((c) => ({
            id: c.id,
            type: typeInfo(c.type),
            title: c.title,
          }))}
          titles="all"
          {...(onOpen ? { onOpen } : {})}
        />
      ) : null}
      <div className={s.top}>
        <RefBadge kind="item" id={id} type={typeInfo(type)} />
        <span className={s.meta}>{type.name}</span>
        <span className={s.grow} />
        {header.webUrl ? (
          <Button variant="secondary" icon="external" onClick={onOpenWeb}>
            See in Azure DevOps
          </Button>
        ) : null}
        {actions}
      </div>
      <h1 className={s.title}>{title}</h1>
      <div className={s.facts}>
        {groups.map((g, i) => (
          <Fragment key={i}>
            {i > 0 ? <span className={s.spacer} aria-hidden="true" /> : null}
            {g}
          </Fragment>
        ))}
      </div>
    </header>
  );
}
