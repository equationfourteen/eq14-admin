"use client";

import Image from "next/image";
import React, { useEffect, useState } from "react";
import { resolveMediaUrl } from "@/lib/adminStore";
import { cn } from "@/lib/utils";

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({
  avatarUrl,
  fullName,
  className,
}: {
  avatarUrl?: string;
  fullName?: string;
  className?: string;
}) {
  const src = resolveMediaUrl(avatarUrl || "");
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [src]);

  if (src && !imageFailed) {
    return (
      <Image
        src={src}
        alt=""
        width={160}
        height={160}
        unoptimized
        onError={() => setImageFailed(true)}
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }

  return (
    <span className={cn("flex items-center justify-center", className)}>
      {initialsOf(fullName || "Admin Desk")}
    </span>
  );
}
