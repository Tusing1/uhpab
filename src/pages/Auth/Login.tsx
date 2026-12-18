
import React, { useState } from 'react';
import { useLocation, useNavigate, Link, Navigate } from 'react-router-dom';
import { AuthShell } from '@/components/auth/AuthShell';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from '@/contexts/AuthContext';
import { AlertCircle, LogIn } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { isDemoAuthEnabled } from '@/lib/runtimeConfig';
import { authDestination, authLink, describeDestination } from '@/lib/loginReturnPath';
import { PasswordField } from './PasswordField';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { login, user, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = authDestination(location.state?.from, location.search);

  // A confirmation link can establish a session before the form is submitted.
  if (user && !isLoading && destination) return <Navigate to={destination} replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const submittedForm = new FormData(e.currentTarget as HTMLFormElement);
    const submittedEmail = String(submittedForm.get('email') || email).trim();
    const submittedPassword = String(submittedForm.get('password') || password);

    try {
      await login(submittedEmail, submittedPassword);
      navigate(destination ?? '/dashboard', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <AuthShell
      eyebrow="Account access"
      title="Sign in"
      description={destination ? `Sign in to continue to ${describeDestination(destination)}.` : 'Use your account email to return to your research workspace.'}
      icon={<LogIn className="h-6 w-6" />}
      footer={
        <div className="space-y-4 text-center">
          <div className="text-sm text-muted-foreground">
            <span>New here? </span>
            <Link to={authLink('/register', destination)} className="font-medium text-primary hover:underline">
              Create account
            </Link>
          </div>
          {isDemoAuthEnabled && (
            <div className="rounded-lg border bg-muted/40 p-3 text-xs leading-5 text-muted-foreground">
              <p className="font-medium text-foreground">Local demo accounts</p>
              <p>Free: demo@uhpab.edu / password</p>
              <p>Premium: premium@uhpab.edu / password</p>
              <p>School: school@example.edu / password</p>
              <p>Supervisor: akello@school.example / password</p>
              <p>Student: anitah@student.example / password</p>
            </div>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <Alert variant="destructive" className="bg-destructive/10 border-destructive/50">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="text"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="name@example.com"
              defaultValue={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="password">Password</Label>
              <Link to={authLink('/forgot-password', destination)} className="text-sm font-medium text-primary hover:underline">
                Forgot password?
              </Link>
            </div>
            <PasswordField
              id="password"
              name="password"
              autoComplete="current-password"
              defaultValue={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <Button type="submit" className="min-h-11 w-full" disabled={isLoading}>
            {isLoading ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>
      </div>
    </AuthShell>
  );
};

export default Login;
