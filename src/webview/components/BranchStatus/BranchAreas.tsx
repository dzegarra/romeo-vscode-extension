import { branchAreaKey, type BranchAreaView } from "../../../core/branches/branchArea.ts";
import { BranchStatus } from "./BranchStatus.tsx";
import s from "./BranchStatus.module.css";

export interface BranchAreasProps {
  areas: readonly BranchAreaView[];
  /** Keys (`branchAreaKey`) of the areas unfolded. */
  openKeys: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onOpen: (url: string) => void;
  /** The time to draw (stories). */
  now?: Date;
}

/** The areas of the watched branches, stacked; the repository's name above its areas when several repositories are watched. */
export function BranchAreas({ areas, openKeys, onToggle, onOpen, now }: BranchAreasProps) {
  const repositories = [...new Set(areas.map((area) => area.repositoryId))];
  const several = repositories.length > 1;
  return (
    <div className={s.areas}>
      {repositories.map((id) => {
        const own = areas.filter((area) => area.repositoryId === id);
        return (
          <div key={id} className={s.repository}>
            {several && <h2 className={s.repositoryName}>{own[0]?.repository}</h2>}
            {own.map((area) => {
              const key = branchAreaKey(area);
              return (
                <BranchStatus
                  key={key}
                  status={area.status}
                  thresholds={area.thresholds}
                  repositoryId={area.repositoryId}
                  open={openKeys.has(key)}
                  onToggle={() => {
                    onToggle(key);
                  }}
                  onOpen={onOpen}
                  {...(now ? { now } : {})}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
