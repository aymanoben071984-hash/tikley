import { InteractiveGamesStudio } from "@/components/InteractiveGamesStudio";

export default async function InteractiveGameOverlayPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return <div className="min-h-screen bg-transparent"><InteractiveGamesStudio overlayKey={key} /></div>;
}
