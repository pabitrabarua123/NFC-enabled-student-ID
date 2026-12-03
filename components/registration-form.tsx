"use client";

import { Camera, ChevronDown, ImagePlus, Save, UserRound } from "lucide-react";
import Image from "next/image";
import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { saveRegistration } from "@/app/s/[slug]/actions";
import { ActionFeedback } from "@/components/action-feedback";

type Draft = {
  revision: number; fullName: string; departmentId: string; registrationNumber: string;
  photoUrl?: string; signatureUrl?: string;
};

function useSelectedImage() {
  const [image, setImage] = useState<{ file: File; url: string }>();
  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image.url);
  }, [image]);
  return [image, (file: File) => setImage({ file, url: URL.createObjectURL(file) })] as const;
}

export function RegistrationForm({ slug, draft, departments, saved }: {
  slug: string;
  draft: Draft;
  departments: { id: string; name: string }[];
  saved: boolean;
}) {
  const boundSave = saveRegistration.bind(null, slug);
  const [state, submit, pending] = useActionState(boundSave, {});
  const [fullName, setFullName] = useState(draft.fullName);
  const [departmentId, setDepartmentId] = useState(draft.departmentId);
  const [registrationNumber, setRegistrationNumber] = useState(draft.registrationNumber);
  const [photo, setPhoto] = useSelectedImage();
  const [signature, setSignature] = useSelectedImage();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [photoError, setPhotoError] = useState<string>();
  const [signatureError, setSignatureError] = useState<string>();
  const camera = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const photoUrl = photo?.url ?? draft.photoUrl;
  const signatureUrl = signature?.url ?? draft.signatureUrl;

  useEffect(() => () => stream.current?.getTracks().forEach((track) => track.stop()), []);

  function stopCamera() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (camera.current) camera.current.srcObject = null;
    setCameraOpen(false);
    setReady(false);
  }

  async function openCamera() {
    setPhotoError(undefined);
    setNotice(undefined);
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhotoError("Camera access needs HTTPS or localhost and a browser with camera support.");
      return;
    }

    setOpening(true);
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      if (!camera.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      camera.current.srcObject = media;
      setCameraOpen(true);
      await camera.current.play();
    } catch (error) {
      stopCamera();
      const denied = error instanceof DOMException && error.name === "NotAllowedError";
      setPhotoError(denied ? "Allow camera access in your browser settings and try again." : "No usable camera was found. Check that your camera is connected and available.");
    } finally {
      setOpening(false);
    }
  }

  function capturePhoto() {
    const video = camera.current;
    if (!video?.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 600;
    const context = canvas.getContext("2d");
    if (!context) return;
    const width = Math.min(video.videoWidth, video.videoHeight * 0.8);
    const height = width / 0.8;
    context.drawImage(video, (video.videoWidth - width) / 2, (video.videoHeight - height) / 2, width, height, 0, 0, 480, 600);
    canvas.toBlob((blob) => {
      if (!blob) {
        setPhotoError("We couldn’t capture the photo. Try again.");
        return;
      }
      setPhoto(new File([blob], "passport-photo.jpg", { type: "image/jpeg" }));
      stopCamera();
    }, "image/jpeg", 0.9);
  }

  function checkReview(event: FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (!(submitter instanceof HTMLButtonElement) || submitter.value !== "review") return;
    if ((photo || draft.photoUrl) && (signature || draft.signatureUrl)) return;
    event.preventDefault();
    setNotice("Add both the photo and signature before reviewing your card. You can save your details as a draft.");
  }

  return (
    <form action={(data) => {
      if (photo) data.set("photo", photo.file);
      if (signature) data.set("signature", signature.file);
      stopCamera();
      setNotice(undefined);
      submit(data);
    }} onSubmit={checkReview} className="registration-form">
      <input type="hidden" name="revision" value={draft.revision} />
      <div className="workspace-grid">
        <section className="panel form-panel">
          <h2>Student details</h2>
          <p>Enter your information as it appears in school records.</p>
          <div className="form-fields">
            <label className="field"><span>Full name</span>
              <input name="fullName" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} required minLength={2} maxLength={90} placeholder="e.g. Sam Rivera" />
            </label>
            <label className="field"><span>Registration number</span>
              <input name="registrationNumber" value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} required minLength={2} maxLength={40} autoCapitalize="characters" spellCheck={false} placeholder="e.g. STU-2026-01452" />
            </label>
            <label className="field"><span>Department</span>
              <span className="select-wrap">
                <select name="departmentId" value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} required>
                  <option value="" disabled>Choose a department</option>
                  {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                </select>
                <ChevronDown size={18} aria-hidden />
              </span>
            </label>
          </div>
        </section>

        <section className="panel form-panel media-panel">
          <h2>Photo and signature</h2>
          <div className="media-section">
            <div className="media-row">
              <div className="capture-display">
                <video ref={camera} playsInline muted hidden={!cameraOpen} onCanPlay={() => setReady(true)} aria-label="Live camera preview" />
                {!cameraOpen && (photoUrl
                  ? <Image src={photoUrl} width={84} height={105} unoptimized alt="Your passport photo" />
                  : <UserRound size={31} strokeWidth={1.25} aria-hidden />)}
              </div>
              <div className="media-copy">
                <h3>Passport photo</h3>
                <p>Face the camera in good lighting. Keep your face centered in the frame.</p>
                {cameraOpen ? (
                  <div className="media-actions">
                    <button disabled={!ready || pending} type="button" className="button button-small button-primary" onClick={capturePhoto}>Take photo</button>
                    <button type="button" className="text-button" onClick={stopCamera}>Cancel</button>
                  </div>
                ) : (
                  <button disabled={opening || pending} className="button button-small button-outline" type="button" onClick={openCamera}>
                    <Camera size={17} aria-hidden /> {opening ? "Opening…" : photoUrl ? "Retake photo" : "Open camera"}
                  </button>
                )}
              </div>
            </div>
            {photoError && <p className="inline-error" role="alert">{photoError}</p>}
          </div>
          <div className="media-section signature-section">
            <div className="media-copy">
              <h3>Signature image</h3>
              <p>Choose a clear JPEG or PNG up to 2.5 MB.</p>
              {signatureUrl && <Image className="signature-preview" src={signatureUrl} width={190} height={54} unoptimized alt="Your uploaded signature" />}
              <label className="file-control button button-small button-outline">
                <ImagePlus size={17} aria-hidden /> {signatureUrl ? "Replace signature" : "Upload signature"}
                <input type="file" accept="image/png,image/jpeg" aria-label="Upload signature image" disabled={pending} onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 2.5 * 1024 * 1024) {
                    setSignatureError("Choose a JPEG or PNG image up to 2.5 MB.");
                    return;
                  }
                  setSignature(file);
                  setSignatureError(undefined);
                  setNotice(undefined);
                }} />
              </label>
              {signatureError && <p className="inline-error" role="alert">{signatureError}</p>}
            </div>
          </div>
        </section>
      </div>

      <ActionFeedback error={state.error ?? notice} message={saved ? "Your draft was saved." : undefined} />
      <div className="form-actions">
        <button type="submit" name="intent" value="save" className="button button-outline" disabled={pending}><Save size={17} aria-hidden /> Save draft</button>
        <button type="submit" name="intent" value="review" className="button button-primary" disabled={pending}>{pending ? "Saving…" : "Review ID card"}</button>
      </div>
    </form>
  );
}
