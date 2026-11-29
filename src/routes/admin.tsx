import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { ArrowLeft, Database, LogOut, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { AdminAppointmentsTab } from "@/components/admin/AdminAppointmentsTab";
import { AdminProductsTab } from "@/components/admin/AdminProductsTab";
import { AdminPromotionsTab } from "@/components/admin/AdminPromotionsTab";
import { AdminReservationsTab } from "@/components/admin/AdminReservationsTab";
import { SHOP_CONFIG } from "@/lib/shop-config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getFirebaseAuth, getStorageMode, isFirebaseConfigured } from "@/lib/firebase";
import { fetchAdminDashboardData, seedStarterCatalogToFirestore } from "@/lib/vesa-store";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: `Barber Manager — ${SHOP_CONFIG.name}` },
      {
        name: "description",
        content: `Manage ${SHOP_CONFIG.name} products, reservations, sales alerts, and appointments.`,
      },
      { property: "og:title", content: `Barber Manager — ${SHOP_CONFIG.name}` },
      {
        property: "og:description",
        content: `Manage ${SHOP_CONFIG.name} products, reservations, sales alerts, and appointments.`,
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BarberAdminPage,
});

function BarberAdminPage() {
  const queryClient = useQueryClient();
  const firebaseEnabled = isFirebaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!firebaseEnabled);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!firebaseEnabled) return;
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthReady(true);
      return;
    }
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
  }, [firebaseEnabled]);

  const canLoadDashboard = !firebaseEnabled || user !== null;

  const { data, isLoading, error: loadError, refetch } = useQuery({
    queryKey: ["vesa-admin-dashboard", user?.uid ?? "local"],
    queryFn: () => fetchAdminDashboardData(),
    enabled: authReady && canLoadDashboard,
  });

  async function handleRefresh() {
    await refetch();
    await queryClient.invalidateQueries({ queryKey: ["vesa-storefront"] });
  }

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const auth = getFirebaseAuth();
    if (!auth) return;
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      toast.success("Signed in");
    } catch {
      setAuthError("Invalid barber email or password.");
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSignOut() {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await signOut(auth);
    toast.success("Signed out");
  }

  async function handleSeedStarter() {
    setSeeding(true);
    try {
      await seedStarterCatalogToFirestore();
      await handleRefresh();
      toast.success("Starter services, barbers, products, and offer saved to Firestore");
    } catch {
      toast.error("Could not seed Firestore — verify your UID is added in the admins collection.");
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4 sm:px-10">
          <div className="flex items-center gap-4">
            <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" />
              Back to shop
            </Link>
            <span className="font-display text-2xl font-semibold text-foreground">
              {SHOP_CONFIG.name} · Manager
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
              <Database className="size-3.5 text-brass" />
              {getStorageMode() === "firebase" ? "Firebase Firestore Live" : "Local Preview Mode"}
            </span>
            {firebaseEnabled && user && (
              <Button type="button" variant="outline" size="sm" onClick={handleSignOut} className="gap-1.5">
                <LogOut className="size-3.5" />
                Sign out
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10 sm:px-10">
        {!firebaseEnabled && (
          <div className="mb-8 rounded-md border border-brass/40 bg-accent/50 px-5 py-4 text-sm text-foreground">
            <strong>Preview mode:</strong> Changes save in this browser right now so you can test
            every feature. To go live on Google Firebase&apos;s free plan, add your Firebase config
            keys in <code>.env.local</code> and follow <code>FIREBASE_DEPLOY.md</code>.
          </div>
        )}

        {firebaseEnabled && !authReady ? (
          <p className="text-sm text-muted-foreground">Checking barber session...</p>
        ) : firebaseEnabled && !user ? (
          <form
            onSubmit={handleSignIn}
            noValidate
            className="mx-auto max-w-md space-y-4 rounded-md border border-border bg-card p-6 sm:p-8"
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="size-5 text-brass" />
              <h1 className="text-3xl font-semibold">Barber sign in</h1>
            </div>
            <p className="text-sm text-muted-foreground">
              Sign in with the barber email &amp; password created in your Firebase project.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="admin-email">Email</Label>
              <Input id="admin-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-pass">Password</Label>
              <Input id="admin-pass" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            {authError && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {authError}
              </p>
            )}
            <Button type="submit" disabled={signingIn} className="w-full">
              {signingIn ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        ) : loadError ? (
          <div className="rounded-md border border-destructive/40 bg-card p-6 text-sm">
            <p className="font-semibold text-destructive">Admin access not enabled for this user yet.</p>
            {user && (
              <p className="mt-2 text-muted-foreground">
                In Firebase Console → Firestore Database, create collection <code>admins</code> with
                document ID <code>{user.uid}</code>, then refresh this page.
              </p>
            )}
          </div>
        ) : isLoading || !data ? (
          <p className="text-sm text-muted-foreground">Loading barber manager...</p>
        ) : (
          <div className="space-y-6">
            {data.firestoreNeedsSeed && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-brass/50 bg-accent/40 p-4 text-sm">
                <p>Your Firestore database is empty. Load {SHOP_CONFIG.name}&apos;s starter services, barbers, products, and sample offer?</p>
                <Button type="button" size="sm" disabled={seeding} onClick={handleSeedStarter}>
                  {seeding ? "Loading..." : "Load starter catalog"}
                </Button>
              </div>
            )}

            <Tabs defaultValue="products" className="space-y-6">
              <TabsList className="flex h-auto flex-wrap justify-start gap-1">
                <TabsTrigger value="products">Products ({data.products.length})</TabsTrigger>
                <TabsTrigger value="reservations">
                  Product Reservations ({data.reservations.length})
                </TabsTrigger>
                <TabsTrigger value="promotions">
                  Sales &amp; Alerts ({data.promotions.length})
                </TabsTrigger>
                <TabsTrigger value="appointments">
                  Appointments ({data.appointments.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="products">
                <AdminProductsTab products={data.products} onChanged={handleRefresh} />
              </TabsContent>
              <TabsContent value="reservations">
                <AdminReservationsTab
                  products={data.products}
                  reservations={data.reservations}
                  onChanged={handleRefresh}
                />
              </TabsContent>
              <TabsContent value="promotions">
                <AdminPromotionsTab promotions={data.promotions} onChanged={handleRefresh} />
              </TabsContent>
              <TabsContent value="appointments">
                <AdminAppointmentsTab appointments={data.appointments} onChanged={handleRefresh} />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </main>
    </div>
  );
}