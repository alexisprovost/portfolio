import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { useIntl } from "react-intl";
import { FiArrowLeft, FiSearch, FiX } from "react-icons/fi";
import { useWebHaptics } from "web-haptics/react";
import type Fuse from "fuse.js";
import { PageLayout } from "@/components/layout";
import { ProjectCard, ProjectCardSkeleton } from "@/components/projects";
import { ThemeToggle, LanguageToggle } from "@/components/shared";
import { getProjectsCache, getSearchIndexCache, type SearchIndexEntry } from "@/lib/projectsCache";
import translate from "@/i18n/translate";
import useDocumentTitle from "@/hooks/useDocumentTitle";
import { cn } from "@/lib/utils";

interface ProjectsPageProps {
  locale: string;
  onLocaleChange: (locale: string) => void;
}

interface Tech {
  id: string | number;
  name: string;
}

export const ProjectsPage = ({ locale, onLocaleChange }: ProjectsPageProps) => {
  useDocumentTitle("Projects");
  const haptic = useWebHaptics();
  const intl = useIntl();

  const [projects, setProjects] = useState<any[]>([]);
  const [searchIndex, setSearchIndex] = useState<SearchIndexEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [fuse, setFuse] = useState<Fuse<SearchIndexEntry> | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 120);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const loadProjects = async () => {
      setError(false);
      setLoading(true);

      const projCache = getProjectsCache(locale);
      const idxCache = getSearchIndexCache(locale);

      if (projCache.data) setProjects(projCache.data);
      if (idxCache.data) setSearchIndex(idxCache.data);

      if (projCache.data && idxCache.data) {
        setLoading(false);
        return;
      }

      try {
        const [projData, idxData] = await Promise.all([
          projCache.fetch(),
          idxCache.fetch().catch(() => [] as SearchIndexEntry[]),
        ]);
        setProjects(projData);
        setSearchIndex(idxData);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    };

    loadProjects();
  }, [locale]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (!searchIndex.length) {
      setFuse(null);
      return;
    }
    let cancelled = false;
    import("fuse.js").then(({ default: FuseCtor }) => {
      if (cancelled) return;
      setFuse(
        new FuseCtor(searchIndex, {
          keys: [
            { name: "name", weight: 0.5 },
            { name: "technologies.name", weight: 0.25 },
            { name: "searchText", weight: 0.15 },
            { name: "keywords", weight: 0.1 },
          ],
          threshold: 0.35,
          ignoreLocation: true,
          minMatchCharLength: 2,
        })
      );
    });
    return () => {
      cancelled = true;
    };
  }, [searchIndex]);

  const filteredProjects = useMemo(() => {
    const q = debouncedQuery.trim();
    if (!q) return projects;
    if (fuse) {
      const matchedIds = new Set(fuse.search(q).map((r) => String(r.item.id)));
      return projects.filter((p: { id: string | number }) => matchedIds.has(String(p.id)));
    }
    const lc = q.toLowerCase();
    return projects.filter((p: { name?: string; description?: string; technologies?: Tech[] }) => {
      const haystack = [
        p.name ?? "",
        p.description ?? "",
        ...(p.technologies ?? []).map((t) => t.name),
      ].join(" ").toLowerCase();
      return haystack.includes(lc);
    });
  }, [projects, debouncedQuery, fuse]);

  const clearQuery = () => {
    haptic.trigger("light");
    setQuery("");
  };

  return (
    <>
      {/* Fixed Header */}
      <motion.div
        className={cn(
          "fixed top-0 left-0 right-0 z-50 px-5 sm:px-6 pb-4 transition-all duration-200",
          "pt-[calc(env(safe-area-inset-top)+1rem)]",
          "border-b border-transparent",
          scrolled
            ? "backdrop-blur-md bg-sand/80 border-sand-dark/30 [html[data-theme='dark']_&]:bg-warm-black/80 [html[data-theme='dark']_&]:border-charcoal-light/20"
            : "bg-transparent"
        )}
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="flex justify-between items-center max-w-4xl mx-auto">
          <Link
            to="/"
            onClick={() => haptic.trigger("medium")}
            className={cn(
              "inline-flex items-center gap-2 text-sm font-medium transition-colors",
              "-ml-3 px-3 py-3 rounded-lg min-h-[44px] min-w-[44px]",
              "text-charcoal hover:text-coral",
              "[html[data-theme='dark']_&]:text-sand [html[data-theme='dark']_&]:hover:text-warm-peach"
            )}
          >
            <FiArrowLeft />
            {translate("app.nav.home")}
          </Link>

          <div className="flex items-center gap-2">
            <LanguageToggle locale={locale} onChange={onLocaleChange} />
            <ThemeToggle />
          </div>
        </div>
      </motion.div>

      <PageLayout maxWidth="lg">
        {/* Spacer for fixed header */}
        <div className="h-14" />

        {/* Title */}
        <motion.div
          className="text-center mb-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <h1
            className={cn(
              "text-3xl sm:text-4xl font-display font-bold mb-2",
              "text-charcoal [html[data-theme='dark']_&]:text-sand"
            )}
          >
            {translate("app.nav.projects")}
          </h1>
        </motion.div>

        {/* Search */}
        <div className="mb-8 max-w-md mx-auto">
          <div className="relative">
            <FiSearch
              className={cn(
                "absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4",
                "text-charcoal/40 [html[data-theme='dark']_&]:text-sand/40"
              )}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={intl.formatMessage({ id: "app.projects.searchPlaceholder" })}
              aria-label={intl.formatMessage({ id: "app.projects.searchPlaceholder" })}
              className={cn(
                "w-full pl-9 pr-9 py-2.5 rounded-full text-base",
                "bg-white/40 [html[data-theme='dark']_&]:bg-white/5",
                "border border-sand-dark/40 [html[data-theme='dark']_&]:border-white/10",
                "text-charcoal placeholder:text-charcoal/40",
                "[html[data-theme='dark']_&]:text-sand [html[data-theme='dark']_&]:placeholder:text-sand/40",
                "focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/40",
                "transition-colors",
                "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
              )}
            />
            {query.length > 0 && (
              <button
                onClick={clearQuery}
                aria-label={intl.formatMessage({ id: "app.projects.clearFilters" })}
                className={cn(
                  "absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full",
                  "text-charcoal/50 hover:text-charcoal hover:bg-charcoal/5",
                  "[html[data-theme='dark']_&]:text-sand/50 [html[data-theme='dark']_&]:hover:text-sand [html[data-theme='dark']_&]:hover:bg-sand/5",
                  "transition-colors"
                )}
              >
                <FiX className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Content — overlapping crossfade so skeleton + cards morph as one motion */}
        <AnimatePresence mode="popLayout" initial={false}>
          {loading ? (
            <motion.div
              key="skeletons"
              className="space-y-6 w-full"
              initial={{ opacity: 1, filter: "blur(0px)" }}
              animate={{ opacity: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, filter: "blur(10px)" }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              style={{ width: "100%" }}
            >
              {[0, 1, 2].map((i) => (
                <ProjectCardSkeleton key={i} />
              ))}
            </motion.div>
          ) : error ? (
            <motion.div
              key="error"
              className="text-center py-16 w-full"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              style={{ width: "100%" }}
            >
              <p
                className={cn(
                  "text-charcoal-light [html[data-theme='dark']_&]:text-sand/60"
                )}
              >
                {translate("app.loading.error", { br: <br /> })}
              </p>
            </motion.div>
          ) : filteredProjects.length === 0 ? (
            <motion.div
              key="empty"
              className="text-center py-16 w-full"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              style={{ width: "100%" }}
            >
              <p
                className={cn(
                  "text-charcoal-light [html[data-theme='dark']_&]:text-sand/60"
                )}
              >
                {translate("app.projects.noResults")}
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="results"
              className="space-y-6 w-full"
              initial={{ opacity: 0, filter: "blur(10px)" }}
              animate={{ opacity: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0 }}
              transition={{
                opacity: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
                filter: { duration: 0.85, ease: [0.22, 1, 0.36, 1] },
              }}
              style={{ width: "100%" }}
            >
              {filteredProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  locale={locale}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </PageLayout>
    </>
  );
};

export default ProjectsPage;
