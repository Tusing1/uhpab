import { FormEvent, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { authDestination, authLink } from "@/lib/loginReturnPath";
import { AlertCircle, MailCheck } from "lucide-react";

import { AuthShell } from "@/components/auth/AuthShell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

const ForgotPassword = () => {
  const location = useLocation();
  const login = authLink('/login', authDestination(location.state?.from, location.search));
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setIsSubmitting(true);

    try {
      if (!supabase) {
        throw new Error("Password reset is not configured for this deployment.");
      }

      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/login`,
      });

      if (resetError) throw resetError;
      setMessage("If an account exists for this address, open the latest link in your email to choose a new password.");
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : "Password reset could not be started.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Reset password"
      description="Enter your account email and we will send a secure reset link."
      icon={<MailCheck className="h-6 w-6" />}
      backTo={login}
      backLabel="Back to sign in"
      footer={
        <div className="text-center text-sm text-muted-foreground">
          <Link to={login} className="font-medium text-primary hover:underline">
            I remember my password
          </Link>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <Alert variant="destructive" className="bg-destructive/10">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {message && (
          <Alert role="status" className="border-success/25 bg-success-muted text-success">
            <MailCheck className="h-4 w-4" />
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="name@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Sending reset link..." : "Send reset link"}
          </Button>
        </form>
      </div>
    </AuthShell>
  );
};

export default ForgotPassword;
