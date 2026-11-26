import { Fragment, type ReactNode } from "react";
import type { HeaderModel, TypeMarker as TypeModel } from "../../detailsProtocol.ts";
import type { TypeInfo } from "../types.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Badge } from "../Badge/Badge.tsx";
import { Breadcrumb } from "../Breadcrumb/Breadcrumb.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { TypeMarker } from "../TypeMarker/TypeMarker.tsx";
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
}

/** The top of the details page: parent, type and id, title, then who, sprint, badges, tags and design links. */
export function DetailsHeader({ header, onOpen, onOpenWeb, onOpenLink }: DetailsHeaderProps) {
  const {
    breadcrumb: parent,
    type,
    id,
    title,
    badges,
    tags,
    sprint,
    assignee,
    designLinks,
  } = header;

  const groups: ReactNode[] = [
    <Fragment key="who">
      {assignee ? <Avatar name={assignee.name} size="sm" /> : null}
      <span className={assignee ? s.who : s.meta}>{assignee ? assignee.name : "Unassigned"}</span>
    </Fragment>,
  ];
  if (sprint || badges.length > 0 || tags.length > 0)
    groups.push(
      <Fragment key="facts">
        {sprint ? (
          <Badge tone={sprint.current ? "accent" : "neutral"} icon="calendar">
            {sprint.name}
          </Badge>
        ) : null}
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
    <header className={s.root}>
      {parent ? (
        <a
          className={s.parent}
          href={`#${parent.id}`}
          onClick={(e) => {
            e.preventDefault();
            onOpen?.(parent.id);
          }}
        >
          <Breadcrumb
            items={[{ id: parent.id, type: typeInfo(parent.type), title: parent.title }]}
          />
        </a>
      ) : null}
      <div className={s.top}>
        <TypeMarker type={typeInfo(type)} size="md" />
        <span className={s.meta}>{type.name}</span>
        <span className={s.id}>#{id}</span>
        <span className={s.grow} />
        {header.webUrl ? (
          <Button variant="secondary" icon="external" onClick={onOpenWeb}>
            See in Azure DevOps
          </Button>
        ) : null}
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
