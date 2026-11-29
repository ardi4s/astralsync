import { ArrowUpRight } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { useListMotion } from "../../../lib/listMotion";
import {
  actions,
  caption as captionStyle,
  groupHeading,
  pageCell,
  pageLead,
  linkAction,
  row,
  table,
  tableWrap,
  td,
  th,
  title,
  url,
} from "./DataTable.styles";

type DataTableProps = {
  caption: string;
  /** Column names. A last, visually hidden "Actions" column is added. */
  columns: string[];
  children: ReactNode;
  /** Ids of the rows (`DataRow flipId`), in order: when they change the rows glide, arrive and leave. */
  flipIds?: readonly string[];
};

export function DataTable({ caption, columns, children, flipIds = [] }: DataTableProps) {
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  useListMotion(bodyRef, flipIds);
  return (
    <div className={tableWrap()}>
      <table className={table()}>
        <caption className={captionStyle()}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((name) => (
              <th scope="col" className={th()} key={name}>
                {name}
              </th>
            ))}
            <th scope="col" className={th()}>
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody ref={bodyRef}>{children}</tbody>
      </table>
    </div>
  );
}

/** A heading row that spans the table: the day a run of rows belongs to. */
export function DataGroupRow({ label, span }: { label: string; span: number }) {
  return (
    <tr data-reveal="">
      <th scope="rowgroup" colSpan={span} className={groupHeading()}>
        {label}
      </th>
    </tr>
  );
}

export function DataRow({ children, flipId }: { children: ReactNode; flipId?: string }) {
  return (
    <tr className={row()} data-appear="" data-flip={flipId}>
      {children}
    </tr>
  );
}

export function DataCell({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn(td(), className)}>{children}</td>;
}

/** Page title link with its host underneath. */
export function PageCell({
  href,
  label,
  host,
  leading,
}: {
  href: string;
  label: string;
  host: string;
  /** A site icon (`SiteAvatar`) shown in front of the title. */
  leading?: ReactNode;
}) {
  const text = (
    <div>
      <a className={title()} href={href} target="_blank" rel="noreferrer">
        {label}
      </a>
      <span className={url()}>{host}</span>
    </div>
  );
  return (
    <DataCell>
      {leading ? (
        <div className={pageCell()}>
          <span className={pageLead()} aria-hidden="true">
            {leading}
          </span>
          {text}
        </div>
      ) : (
        text
      )}
    </DataCell>
  );
}

export function ActionsCell({
  href,
  openLabel,
  children,
}: {
  href: string;
  openLabel: string;
  children: ReactNode;
}) {
  return (
    <DataCell>
      <div className={actions()}>
        {children}
        <a className={linkAction()} href={href} target="_blank" rel="noreferrer" aria-label={openLabel}>
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
    </DataCell>
  );
}
