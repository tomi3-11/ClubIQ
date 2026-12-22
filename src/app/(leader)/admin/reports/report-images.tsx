"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { fileStatusLabels, PrivateAttachmentUpload, usePrivateAttachmentFiles, type PrivateFile } from "@/components/ui/private-attachments";
import { fileDownload } from "@/components/ui/rich-document";

const formats = [
  { label: "JPEG", mime: "image/jpeg", extension: ".jpg" },
  { label: "JPEG", mime: "image/jpeg", extension: ".jpeg" },
  { label: "PNG", mime: "image/png", extension: ".png" },
];

export function ReportImages({ reportId, attachments, available, disabled, insert, attached, remove }: {
  reportId: string; attachments: ReturnType<typeof usePrivateAttachmentFiles>; available: boolean; disabled: boolean;
  insert: (id: string, alt: string, title: string) => void;
  attached: string[];
  remove: (id: string) => void;
}) {
  const { files, setFiles, waiting, checking, checkStatus, error } = attachments;
  const [selected, setSelected] = useState<PrivateFile>();
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  return (
    <div className="grid gap-3">
      {available ? <PrivateAttachmentUpload scope={{ purpose: "REPORT_IMAGE", intendedResourceType: "report" }}
        resourceId={reportId} formats={formats} maxBytes={5 * 1024 ** 2} label="Choose report image" uploadLabel="Upload image"
        disabled={disabled} onAllocate={(file) => setFiles((items) => [...items, file])} />
        : <p className="text-muted">File scanning is unavailable.</p>}
      {waiting && <Button variant="outline" className="w-fit" pending={checking} onClick={checkStatus}>Check attachment status</Button>}
      {error && <p role="alert" className="ui-field__error">{error}</p>}
      {!!files.length && <ul className="m-0 grid list-none gap-2 p-0">
        {files.map((item) => <li key={item.id} className="grid gap-2 rounded-lg border border-border p-3">
          <p className="break-words font-semibold">{item.originalName}</p><p role="status" className="text-sm text-muted">{fileStatusLabels[item.state]}</p>
          {item.state === "READY" && <div className="flex flex-wrap items-center gap-2">
            <a href={fileDownload(item.id)} target="_blank" rel="noreferrer" className="text-sm underline">Preview file (new tab)</a>
            <Dialog open={selected?.id === item.id} onOpenChange={(open) => {
              setSelected(open ? item : undefined);
              if (open) { setAlt(""); setCaption(""); }
            }} trigger={<Button variant="outline" disabled={disabled}>Insert image</Button>}
              title="Insert image" description="Add a description for readers who use assistive technology. A caption is optional."
              actions={<Button onClick={() => { insert(item.id, alt.trim(), caption.trim()); setSelected(undefined); }}>Add image to report</Button>}>
              <div className="grid gap-3">
                <TextField label="Alternative text" value={alt} maxLength={400} onChange={(event) => setAlt(event.currentTarget.value)} />
                <TextField label="Caption (optional)" value={caption} maxLength={200} onChange={(event) => setCaption(event.currentTarget.value)} />
              </div>
            </Dialog>
            {attached.includes(item.id) && <Button variant="ghost" disabled={disabled} onClick={() => remove(item.id)}>Remove draft reference</Button>}
          </div>}
        </li>)}
      </ul>}
    </div>
  );
}
