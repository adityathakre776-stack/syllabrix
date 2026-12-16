"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function MaterialDownloadButton({
  materialId,
  label = "Download",
}: {
  materialId: string;
  label?: string;
}) {
  const [loading, setLoading] = useState(false);

  async function handleDownload() {
    setLoading(true);
    try {
      const res = await fetch(`/api/materials/${materialId}/download`);
      const data = await res.json();
      if (!res.ok || !data.url) {
        toast.error(data.error || "Unable to open material.");
        return;
      }
      window.open(data.url, "_blank", "noopener,noreferrer");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button size="sm" variant="outline" className="w-full" onClick={handleDownload} disabled={loading}>
      <Download className="size-3.5" />
      {loading ? "Preparing link..." : label}
    </Button>
  );
}
