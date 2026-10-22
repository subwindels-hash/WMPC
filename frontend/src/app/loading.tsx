import Loading from '@/components/ui/Loading';

/** Root App Router fallback for initial startup and genuine route transitions. */
export default function LoadingScreen() {
  return <Loading fullScreen text="Preparing your marketplace…" tagline />;
}
