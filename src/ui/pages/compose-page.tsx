import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { newDraftId } from "../../lib/drafts";
import { Composer } from "../components/composer";

export function ComposePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const draftId = searchParams.get("draft");

  useEffect(() => {
    if (draftId) return;
    const next = new URLSearchParams(searchParams);
    next.set("draft", newDraftId());
    navigate(`/compose?${next}`, { replace: true });
  }, [draftId, searchParams, navigate]);

  function leave() {
    const hasPrevious = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
    if (hasPrevious) navigate(-1);
    else navigate("/inbox");
  }

  if (!draftId) return null;
  return (
    <Composer
      draftId={draftId}
      emailId={searchParams.get("email")}
      mailboxId={searchParams.get("box")}
      to={searchParams.get("to")}
      mode={searchParams.get("mode") ?? "reply"}
      onLeave={leave}
    />
  );
}
