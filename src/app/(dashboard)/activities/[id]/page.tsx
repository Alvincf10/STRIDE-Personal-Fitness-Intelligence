"use client";

import { useParams } from "next/navigation";
import { ActivityDetailView } from "@/components/activities/activity-detail-view";

export default function ActivityDetailPage() {
  const params = useParams<{ id: string }>();
  return <ActivityDetailView activityId={params.id} />;
}
