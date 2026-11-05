import { useQuery } from '../../../src/context/RemoteContext';
import { useAnimeSearch, QueryFooter } from '../../../src/remote-ui';
import { adaptCountry, countryRatingLabel, metricCode } from '../../../src/map-data';
import { adaptAnime } from '../../../src/api/remote';
import { countryTop as selectCountryTop } from '../../../src/api/country-top';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Action,
  AnimeCard,
  Chips,
  EmptyState,
  Screen,
  SearchBar,
  Section,
} from '../../../src/components';
import {
  anime,
  findAnime,
  getCountryMetric,
  getMapMetric,
  getParam,
  mapMetrics,
} from '../../../src/data';
import { theme } from '../../../src/theme';
import { WorldMap } from '../../../src/WorldMap';

export default function MapScreen() {
  const params = useLocalSearchParams<{
    metric?: string | string[];
    animeId?: string | string[];
    pais?: string | string[];
  }>();
  const incomingMetric = getParam(params.metric);
  const initialAnime = findAnime(getParam(params.animeId));
  const [metric, setMetric] = useState(
    getMapMetric(incomingMetric, getParam(params.animeId) ? 'anime' : 'reviews'),
  );
  const [selectedAnimeId, setSelectedAnimeId] = useState(
    initialAnime?.id ?? getParam(params.animeId) ?? '',
  );
  const [animeQuery, setAnimeQuery] = useState(initialAnime?.title ?? '');
  const map = useQuery(metric === 'anime' && !selectedAnimeId ? undefined : '/explore/map', {
    metric: metricCode(metric),
    ...(metric === 'anime' ? { animeId: selectedAnimeId } : {}),
    period: 'all',
  });
  const countries = (map.data?.items ?? []).map(
    adaptCountry,
  ) as import('../../../src/data').Country[];
  const [selectedCountryId, setSelectedCountryId] = useState(getParam(params.pais) ?? 'argentina');
  const selectedCountry = countries.find((item) => item.id === selectedCountryId) ?? countries[0];
  const detail = useQuery(
    selectedCountry ? `/explore/countries/${selectedCountry.id}` : undefined,
    { ...(metric === 'anime' && selectedAnimeId ? { animeId: selectedAnimeId } : {}) },
  );
  useQuery(selectedAnimeId ? `/anime/${selectedAnimeId}` : undefined);
  const search = useAnimeSearch(animeQuery);
  const selectedAnime = findAnime(selectedAnimeId);
  const searchedTitle = selectedAnime?.title ?? (animeQuery.trim() || 'Anime');
  const animeMatches = search.animes;
  const metricValue = (country: (typeof countries)[number]) =>
    getCountryMetric(country, metric, selectedAnime?.id);
  const sorted = countries.slice().sort((a, b) => metricValue(b) - metricValue(a));
  const topSelection = selectCountryTop(detail.data, metric);
  const countryTop = topSelection.items.map((row) => ({
    ...adaptAnime({
      ...row.anime,
      views: row.views,
      averageRating: row.averageRating,
      popularity: row.popularity,
    }),
    reviewCount: row.reviews as number,
  }));
  const valueLabel = metric === 'reviews' ? 'reviews' : metric === 'anime' ? 'usuarios' : 'vistos';
  const leadingAnime = countryTop[0];
  if (!selectedCountry)
    return (
      <Screen title="Mapa anime mundial" back>
        <Chips
          options={Object.values(mapMetrics)}
          value={mapMetrics[metric]}
          onChange={(label) => setMetric(getMapMetric(label))}
          variant="underline"
        />
        <QueryFooter query={map} />
        <Text style={styles.body}>
          Elegí un anime para comparar usuarios y valoración promedio por país.
        </Text>
        <SearchBar
          value={animeQuery}
          onChangeText={setAnimeQuery}
          placeholder="Escribí el nombre del anime"
        />
        <QueryFooter query={search} />
        {animeMatches.map((item) => (
          <Action
            key={item.id}
            label={item.title}
            onPress={() => {
              setSelectedAnimeId(item.id);
              setAnimeQuery(item.title);
            }}
          />
        ))}
      </Screen>
    );
  return (
    <Screen
      title="Mapa anime mundial"
      subtitle="Descubrí historias y actividad alrededor del mundo."
      back
    >
      <View style={styles.notice}>
        <Ionicons name="information-circle-outline" size={19} color={theme.colors.primarySoft} />
        <Text style={styles.noticeText}>Visualizaciones registradas por país</Text>
      </View>
      <Chips
        options={Object.values(mapMetrics)}
        value={mapMetrics[metric]}
        onChange={(label) => setMetric(getMapMetric(label))}
        variant="underline"
      />
      {metric === 'anime' && (
        <>
          <Section title="Buscar un anime" />
          <SearchBar
            value={animeQuery}
            onChangeText={(value) => {
              setAnimeQuery(value);
              const exact = anime.find(
                (item) => item.title.toLowerCase() === value.trim().toLowerCase(),
              );
              setSelectedAnimeId(exact?.id ?? '');
            }}
            placeholder="Escribí el nombre del anime"
          />
          {animeQuery.trim() !== '' && !selectedAnime && animeMatches.length > 0 && (
            <View style={styles.suggestions}>
              {animeMatches.map((item) => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setAnimeQuery(item.title);
                    setSelectedAnimeId(item.id);
                  }}
                  style={styles.suggestion}
                >
                  <Text style={styles.suggestionText}>{item.title}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Text style={styles.meta}>
            {selectedAnime
              ? `Comparando vistos de ${selectedAnime.title} por país.`
              : `Podés buscar “${searchedTitle}”. Sus estadísticas aparecerán cuando el catálogo esté conectado al backend.`}
          </Text>
        </>
      )}
      {getParam(params.animeId) && !findAnime(getParam(params.animeId)) && (
        <Text style={styles.meta}>El anime solicitado no está disponible. Buscá otro título.</Text>
      )}
      <View style={styles.mapCard}>
        <WorldMap
          selectedId={selectedCountryId}
          onSelect={setSelectedCountryId}
          metric={metric}
          animeId={selectedAnime?.id}
        />
        <View style={styles.legend}>
          <Text style={styles.meta}>Menos actividad</Text>
          <View style={styles.scale}>
            {[0.25, 0.45, 0.65, 0.85, 1].map((opacity) => (
              <View key={opacity} style={[styles.scalePart, { opacity }]} />
            ))}
          </View>
          <Text style={styles.meta}>Más actividad</Text>
        </View>
      </View>
      <Chips
        options={countries.map((country) => `${country.flag} ${country.name}`)}
        value={`${selectedCountry.flag} ${selectedCountry.name}`}
        onChange={(label) =>
          setSelectedCountryId(
            countries.find((country) => `${country.flag} ${country.name}` === label)?.id ??
              countries[0].id,
          )
        }
      />
      <View style={styles.countryCard}>
        <Text style={styles.countryTitle}>
          {selectedCountry.flag} {selectedCountry.name}
        </Text>
        {metric === 'vistos' ? (
          <>
            <Text style={styles.body}>Anime más visto en {selectedCountry.name}</Text>
            <QueryFooter query={detail} />
            {!detail.loading &&
              !detail.error &&
              (leadingAnime ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`Ver ${leadingAnime.title}`}
                  style={styles.leadingAnime}
                  onPress={() =>
                    router.push({
                      pathname: '/explorar/anime/[id]',
                      params: { id: leadingAnime.id },
                    })
                  }
                >
                  <Image source={leadingAnime.image} style={styles.leadingCover} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={styles.leadingTitle}>{leadingAnime.title}</Text>
                    <Text style={styles.body}>
                      {leadingAnime.watched.toLocaleString('es-AR')} usuarios lo vieron en este país
                    </Text>
                    <Text style={styles.meta}>Cada usuario cuenta una vez para este anime.</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.colors.primarySoft} />
                </Pressable>
              ) : (
                <Text style={styles.body}>
                  Todavía no hay actividad para destacar un anime en este país.
                </Text>
              ))}
          </>
        ) : (
          <>
            <Text style={styles.metricTitle}>
              {metricValue(selectedCountry).toLocaleString('es-AR')}{' '}
              <Text style={styles.body}>{valueLabel}</Text>
            </Text>
            <Text style={styles.body}>
              {metric === 'anime' ? searchedTitle : mapMetrics[metric]}
            </Text>
          </>
        )}
        {metric === 'anime' && (
          <Text style={styles.metricTitle}>{countryRatingLabel(selectedCountry)}</Text>
        )}
        <Action
          label="Explorar este país"
          primary
          icon="location-outline"
          disabled={metric === 'anime' && !selectedAnime}
          onPress={() =>
            router.push({
              pathname: '/explorar/mapa/[pais]',
              params: {
                pais: selectedCountry.id,
                metric,
                ...(metric === 'anime' && selectedAnime ? { animeId: selectedAnime.id } : {}),
                origin: 'mapa',
              },
            })
          }
        />
      </View>
      {metric !== 'anime' && (
        <>
          <Section title={`Top 5 · ${selectedCountry.name}`} />
          <Text style={styles.meta}>{topSelection.label}</Text>
          <QueryFooter query={detail} />
          {!detail.loading && !detail.error && countryTop.length === 0 && (
            <EmptyState
              title="Todavía no hay datos para este top"
              text="Se necesitan valoraciones o reviews registradas en este país."
            />
          )}
          <ScrollView
            horizontal
            style={{ flexGrow: 0 }}
            showsHorizontalScrollIndicator={Platform.OS === 'web'}
            contentContainerStyle={styles.horizontal}
          >
            {countryTop.map((item, index) => (
              <View key={item.id} style={{ width: 112, gap: 4 }}>
                <AnimeCard item={item} rank={index + 1} unframed />
                <Text style={styles.meta}>
                  {metric === 'reviews'
                    ? `${item.reviewCount} reviews`
                    : `${item.watched} usuarios`}
                </Text>
              </View>
            ))}
          </ScrollView>
        </>
      )}
      <Section
        title={metric === 'anime' ? `${searchedTitle} por país` : 'Comparación entre países'}
      />
      {sorted.map((country, index) => (
        <View key={country.id} style={styles.countryRow}>
          <Text style={styles.position}>{index + 1}</Text>
          <Text style={styles.countryName}>
            {country.flag} {country.name}
          </Text>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Text style={styles.count}>
              {metricValue(country).toLocaleString('es-AR')}
              {metric === 'anime' ? ' usuarios' : ''}
            </Text>
            {metric === 'anime' && <Text style={styles.count}>{countryRatingLabel(country)}</Text>}
          </View>
        </View>
      ))}
      <Text style={styles.meta}>
        Actividad registrada en Ani-Ren. Para cada anime contamos una valoración vigente por
        usuario; no representa estadísticas de toda la población.
      </Text>
      <QueryFooter query={map} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  leadingAnime: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  leadingCover: { width: 64, height: 90, borderRadius: 7 },
  leadingTitle: { color: theme.colors.text, fontSize: 16, fontWeight: '600' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  noticeText: { color: theme.colors.primarySoft, fontSize: 11 },
  mapCard: {
    paddingVertical: 10,
    paddingHorizontal: 0,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: 'transparent',
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingTop: 10,
    paddingBottom: 4,
  },
  meta: { color: theme.colors.textSecondary, fontSize: 10, lineHeight: 16 },
  scale: { width: 72, height: 6, borderRadius: 4, overflow: 'hidden', flexDirection: 'row' },
  scalePart: { flex: 1, backgroundColor: theme.colors.primary },
  countryCard: {
    paddingVertical: 16,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
  countryTitle: { color: theme.colors.text, fontSize: 21, fontWeight: '700' },
  metricTitle: { color: theme.colors.primarySoft, fontSize: 23, fontWeight: '700' },
  body: { color: theme.colors.textSecondary, fontSize: 12, lineHeight: 18 },
  countryRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: theme.colors.surface,
    alignItems: 'center',
  },
  position: { width: 20, color: theme.colors.primarySoft, fontSize: 12, fontWeight: '700' },
  countryName: { flex: 1, color: theme.colors.text, fontSize: 13 },
  count: { color: theme.colors.primarySoft, fontSize: 13, fontWeight: '600' },
  horizontal: { gap: 8 },
  suggestions: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: theme.colors.surface,
  },
  suggestion: { paddingHorizontal: 13, paddingVertical: 11 },
  suggestionText: { color: theme.colors.text, fontSize: 13 },
});
