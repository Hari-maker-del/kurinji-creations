import type { Metadata } from "next";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <div className="ui-container">
      <div className="ui-auth">
        <h1 className="ui-display ui-h2">Choose a new password</h1>
        <ResetPasswordForm />
      </div>
    </div>
  );
}
