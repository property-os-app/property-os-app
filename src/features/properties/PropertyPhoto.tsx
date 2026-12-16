import { useRef, useState, type ReactNode } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast, type MenuItem } from "@/components/molecules";
import { ConfirmDialog } from "@/components/organisms";
import { errorText } from "@/lib/api";
import { acceptOf, checkFile, PHOTO_RULE } from "@/lib/files";
import { photoForm } from "@/features/documents/form";
import { uploadErrorText } from "@/features/documents/hooks";
import { usePropertyPhoto } from "@/features/properties/hooks";
import type { Property } from "@/types/property";

/**
 * "Add photo" / "Change photo" and "Remove photo" as menu items for the property page's ⋯ (only for property.edit).
 * A picked file is checked here first (JPEG, PNG or WebP, max 5 MB). Render `elements` (the hidden file input and the
 * remove dialog) once on the page; `uploading` is true while a new photo saves.
 */
export function usePropertyPhotoActions(property: Property): { items: MenuItem[]; uploading: boolean; elements: ReactNode } {
  const photo = usePropertyPhoto();
  const inputRef = useRef<HTMLInputElement>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const uploading = photo.isPending && photo.variables?.form !== null;

  const pick = (file: File | undefined) => {
    if (!file) return;
    const problem = checkFile(file, PHOTO_RULE);
    if (problem) {
      toast.error("Couldn't use this photo", { description: problem });
      return;
    }
    photo.mutate(
      { id: property.id, form: photoForm(file) },
      {
        onSuccess: () => toast.success(`Photo of ${property.name} updated`),
        onError: (err) => toast.error("Couldn't upload the photo", { description: uploadErrorText(err, PHOTO_RULE) }),
      },
    );
  };

  const remove = () => {
    setRemoveError(null);
    photo.mutate(
      { id: property.id, form: null },
      {
        onSuccess: () => {
          toast.success(`Photo of ${property.name} removed`);
          setRemoving(false);
        },
        onError: (err) => setRemoveError(errorText(err)),
      },
    );
  };

  const items: MenuItem[] = [
    {
      label: property.photoUrl ? "Change photo" : "Add photo",
      icon: <ImagePlus strokeWidth={1.5} />,
      disabled: photo.isPending,
      onSelect: () => inputRef.current?.click(),
    },
    ...(property.photoUrl
      ? [
          {
            label: "Remove photo",
            icon: <Trash2 strokeWidth={1.5} />,
            disabled: photo.isPending,
            onSelect: () => {
              setRemoveError(null);
              setRemoving(true);
            },
          },
        ]
      : []),
  ];

  const elements = (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={acceptOf(PHOTO_RULE)}
        tabIndex={-1}
        aria-hidden
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <ConfirmDialog
        open={removing}
        onOpenChange={(open) => !open && !photo.isPending && setRemoving(false)}
        title="Remove photo?"
        consequence={`The cover photo of ${property.name} is deleted. You can add a new one any time.`}
        confirmLabel="Remove photo"
        destructive
        onConfirm={remove}
        busy={photo.isPending}
        error={removeError}
      />
    </>
  );

  return { items, uploading, elements };
}
