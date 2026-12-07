import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { api, type LandingFaq } from "../api";
import { Badge, Button, Input, Textarea } from "../components/atoms";
import { Panel } from "../components/molecules";
import type { ActionProps } from "../navigation";

interface FaqDraft {
  question: string;
  answer: string;
}

const EMPTY_DRAFT: FaqDraft = { question: "", answer: "" };

export function FaqsPage({ onChanged, onError }: ActionProps): ReactNode {
  const [faqs, setFaqs] = useState<LandingFaq[]>([]);
  const [draft, setDraft] = useState<FaqDraft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      setFaqs(await api<LandingFaq[]>("/admin/faqs"));
    } catch (cause) {
      onError(cause);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    try {
      if (editingId) {
        await api(`/admin/faqs/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(draft),
        });
        onChanged("FAQ updated.");
      } else {
        await api("/admin/faqs", {
          method: "POST",
          body: JSON.stringify({
            ...draft,
            active: true,
            sortOrder: faqs.length,
          }),
        });
        onChanged("FAQ added.");
      }
      setDraft(EMPTY_DRAFT);
      setEditingId(null);
      await load();
    } catch (cause) {
      onError(cause);
    }
  };

  const update = async (
    faq: LandingFaq,
    changes: Partial<Pick<LandingFaq, "active" | "sortOrder">>
  ): Promise<void> => {
    try {
      await api(`/admin/faqs/${faq._id}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      });
      onChanged("FAQ updated.");
      await load();
    } catch (cause) {
      onError(cause);
    }
  };

  const remove = async (faq: LandingFaq): Promise<void> => {
    if (!window.confirm(`Delete "${faq.question}"?`)) return;
    try {
      await api(`/admin/faqs/${faq._id}`, { method: "DELETE" });
      onChanged("FAQ deleted.");
      if (editingId === faq._id) {
        setEditingId(null);
        setDraft(EMPTY_DRAFT);
      }
      await load();
    } catch (cause) {
      onError(cause);
    }
  };

  return (
    <>
      <Panel title={editingId ? "Edit landing FAQ" : "Add landing FAQ"}>
        <form className="formGrid" onSubmit={(event) => void submit(event)}>
          <Input
            label="Question"
            required
            maxLength={300}
            value={draft.question}
            onChange={(event) =>
              setDraft((current) => ({ ...current, question: event.target.value }))
            }
          />
          <Textarea
            label="Answer"
            required
            maxLength={3000}
            rows={5}
            value={draft.answer}
            onChange={(event) =>
              setDraft((current) => ({ ...current, answer: event.target.value }))
            }
          />
          <div className="buttonRow">
            <Button className="primary" type="submit">
              {editingId ? "Save FAQ" : "Add FAQ"}
            </Button>
            {editingId && (
              <Button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setDraft(EMPTY_DRAFT);
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </form>
      </Panel>

      <Panel title="Landing FAQs">
        <div className="faqAdminList">
          {faqs.map((faq) => (
            <article className="faqAdminCard" key={faq._id}>
              <div className="faqAdminHeading">
                <strong>{faq.question}</strong>
                <Badge tone={faq.active ? "active" : "off"}>
                  {faq.active ? "Published" : "Hidden"}
                </Badge>
              </div>
              <p>{faq.answer}</p>
              <div className="faqAdminActions">
                <Button
                  disabled={faq.sortOrder === 0}
                  onClick={() =>
                    void update(faq, { sortOrder: Math.max(0, faq.sortOrder - 1) })
                  }
                >
                  Move Up
                </Button>
                <Button
                  disabled={faq.sortOrder >= 999}
                  onClick={() =>
                    void update(faq, { sortOrder: Math.min(999, faq.sortOrder + 1) })
                  }
                >
                  Move Down
                </Button>
                <Button
                  onClick={() => {
                    setEditingId(faq._id);
                    setDraft({ question: faq.question, answer: faq.answer });
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  Edit
                </Button>
                <Button onClick={() => void update(faq, { active: !faq.active })}>
                  {faq.active ? "Hide" : "Publish"}
                </Button>
                <Button className="danger" onClick={() => void remove(faq)}>
                  Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
        {faqs.length === 0 && <p>No landing FAQs have been added.</p>}
      </Panel>
    </>
  );
}
