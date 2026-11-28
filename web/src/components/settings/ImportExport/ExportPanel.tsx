import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useId, useState } from "react";
import { getFolders } from "../../../lib/api";
import { flattenFolders } from "../../../lib/folderTree";
import { EXPORT_FORMATS, exportHref } from "../../../lib/transfer";
import { button } from "../../ui/Button/Button.styles";
import { field, formControl, label } from "../../ui/FormControl";
import { hint, panel, row } from "./ImportExport.styles";

/** Download the vault, or one folder of it, as HTML, CSV or JSON. */
export function ExportPanel() {
  const formatId = useId();
  const folderId = useId();
  const [format, setFormat] = useState(EXPORT_FORMATS[0]?.id ?? "netscape-html");
  const [folder, setFolder] = useState("");
  const folders = useQuery({ queryKey: ["folders"], queryFn: getFolders });
  const rows = flattenFolders(folders.data?.folders ?? []);
  const current = EXPORT_FORMATS.find((item) => item.id === format);

  return (
    <div className={panel()}>
      <div className={field()}>
        <label className={label()} htmlFor={formatId}>
          Export format
        </label>
        <select id={formatId} className={formControl()} value={format} onChange={(event) => setFormat(event.target.value)}>
          {EXPORT_FORMATS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        {current ? <p className={hint()}>{current.hint}</p> : null}
      </div>

      <div className={field()}>
        <label className={label()} htmlFor={folderId}>
          What to export
        </label>
        <select id={folderId} className={formControl()} value={folder} onChange={(event) => setFolder(event.target.value)}>
          <option value="">Everything</option>
          {rows.map((item) => (
            <option key={item.folder.id} value={item.folder.id}>
              {item.path}
            </option>
          ))}
        </select>
      </div>

      <div className={row()} data-stretch-buttons>
        <a className={button({ variant: "primary" })} href={exportHref(format, folder || undefined)} download>
          <Download size={16} aria-hidden="true" />
          Download
        </a>
      </div>
      <p className={hint()}>
        History, open tabs, cover images and deleted bookmarks are not included. The file contains your addresses and notes
        in plain text, so keep it private.
      </p>
    </div>
  );
}
