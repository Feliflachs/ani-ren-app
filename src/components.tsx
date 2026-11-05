import { useQuery, useRemote, RemoteNotice } from './context/RemoteContext';
import { adaptPublication } from './api/remote';
import { publicationAnimeIds, type Publication } from './publications';
import { usePublications } from './context/PublicationsContext';
import { useDirectory } from './useDirectory';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { findAnime, type Anime, type AnimeList, type User } from './data';
import { theme } from './theme';
import { useSession } from './context/SessionContext';
import { useSocial } from './context/SocialContext';

type IconName = ComponentProps<typeof Ionicons>['name'];

const rankLooks: Record<string, { icon: IconName; color: string }> = {
  Novato: { icon: 'compass-outline', color: '#6EE7B7' },
  Aprendiz: { icon: 'school-outline', color: '#60A5FA' },
  Experto: { icon: 'flame-outline', color: theme.colors.accentSoft },
  Maestro: { icon: 'diamond-outline', color: '#FBBF24' },
  Leyenda: { icon: 'trophy-outline', color: '#C084FC' },
};

// Aura: insignia visual del rango; no calcula el progreso del usuario.
export function RankInsignia({ rank, size = 34 }: { rank: string; size?: number }) {
  const look = rankLooks[rank] ?? rankLooks.Novato;
  return (
    <View
      accessibilityLabel={`Insignia ${rank}`}
      style={[
        styles.rankInsignia,
        { width: size, height: size, borderRadius: size / 2, borderColor: look.color },
      ]}
    >
      <Ionicons name={look.icon} size={size * 0.55} color={look.color} />
    </View>
  );
}

// Formularios: selector de puntuación en medias estrellas.
export function StarRating({
  value,
  onChange,
  size = 34,
}: {
  value?: number;
  onChange: (value: number | undefined) => void;
  size?: number;
}) {
  const selected = value ?? 0;
  const hitSize = size + 10;
  return (
    <View style={styles.starRating} accessibilityRole="adjustable">
      {Array.from({ length: 5 }, (_, index) => {
        const fullValue = index + 1;
        const halfValue = index + 0.5;
        const icon =
          selected >= fullValue ? 'star' : selected >= halfValue ? 'star-half' : 'star-outline';
        return (
          <View key={fullValue} style={[styles.starHit, { width: hitSize, height: hitSize }]}>
            <Ionicons name={icon} size={size} color={theme.colors.primarySoft} />
            <View style={styles.starTouchAreas}>
              {[halfValue, fullValue].map((next) => (
                <Pressable
                  key={next}
                  accessibilityRole="button"
                  accessibilityLabel={`Puntuar ${next} de 5`}
                  onPress={() => onChange(selected === next ? undefined : next)}
                  style={styles.starHalf}
                />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// Elementos que se repiten de verdad en las pantallas: contenedor, búsqueda, cards y controles.
export function Avatar({
  user: profile,
  size = 42,
  onPress,
}: {
  user?: User;
  size?: number;
  onPress?: () => void;
}) {
  const [failedImage, setFailedImage] = useState<User['image'] | null>(null);
  const { user: currentUser } = useSession();
  const { findUser } = useDirectory();
  const user = profile ?? findUser(currentUser?.id);
  if (!user) return null;
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`Perfil de ${user.name}`}
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
    >
      {failedImage === user.image ? (
        <Text style={styles.initial}>{user.name.slice(0, 1)}</Text>
      ) : (
        <Image
          source={user.image}
          onError={() => setFailedImage(user.image)}
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      )}
    </Pressable>
  );
}

// Estructura común: áreas seguras, teclado, scroll y encabezado.
export function Screen({
  title,
  subtitle,
  back = false,
  children,
  actions,
  avatar = true,
  headerCentered = false,
  onRefresh,
  refreshing = false,
}: {
  title: ReactNode;
  subtitle?: string;
  back?: boolean;
  children: ReactNode;
  actions?: ReactNode;
  avatar?: boolean;
  headerCentered?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/inicio'));
  return (
    <SafeAreaView
      style={styles.screen}
      edges={back ? ['top', 'bottom', 'left', 'right'] : ['top', 'left', 'right']}
    >
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={theme.colors.primarySoft}
              />
            ) : undefined
          }
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          <View style={styles.header}>
            {back && (
              <Pressable
                onPress={goBack}
                accessibilityRole="button"
                accessibilityLabel="Volver"
                hitSlop={10}
                style={styles.back}
              >
                <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
              </Pressable>
            )}
            <View style={styles.heading}>
              <Text style={[styles.title, headerCentered && styles.centeredText]}>{title}</Text>
              {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
            </View>
            {actions ??
              (avatar && !back ? <Avatar onPress={() => router.push('/perfil')} /> : null)}
          </View>
          <RemoteNotice />
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// Controles compartidos: búsqueda, títulos de sección, botones y pestañas.
export function SearchBar({
  value,
  onChangeText,
  onSubmit,
  placeholder = 'Buscar anime, review o usuario',
}: {
  value: string;
  onChangeText: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
}) {
  return (
    <View style={styles.search}>
      <Ionicons name="search-outline" size={21} color={theme.colors.textSecondary} />
      <TextInput
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textSecondary}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        returnKeyType="search"
        autoCorrect={false}
        style={styles.searchInput}
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Limpiar búsqueda"
          hitSlop={8}
        >
          <Ionicons name="close-circle" size={18} color={theme.colors.textSecondary} />
        </Pressable>
      )}
      {onSubmit && (
        <Pressable
          onPress={onSubmit}
          accessibilityRole="button"
          accessibilityLabel="Buscar"
          hitSlop={8}
        >
          <Ionicons name="arrow-forward" size={18} color={theme.colors.primarySoft} />
        </Pressable>
      )}
    </View>
  );
}

export function Section({
  title,
  action = 'Ver todos',
  onPress,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {onPress && (
        <Pressable onPress={onPress} accessibilityRole="button" style={styles.sectionAction}>
          <Text style={styles.link}>{action}</Text>
          <Ionicons name="chevron-forward" size={16} color={theme.colors.primarySoft} />
        </Pressable>
      )}
    </View>
  );
}

export function AnimeCard({
  item,
  width = 112,
  landscape = false,
  rank,
  unframed = true,
  showTitle = true,
  showRating = true,
}: {
  item: Anime;
  width?: number;
  landscape?: boolean;
  rank?: number;
  unframed?: boolean;
  showTitle?: boolean;
  showRating?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/explorar/anime/[id]', params: { id: item.id } })}
      accessibilityRole="button"
      accessibilityLabel={`Ver ${item.title}`}
      style={[styles.animeCard, unframed && styles.unframedAnime, { width }]}
    >
      <View
        style={[
          {
            height: landscape ? width * 0.58 : width * 1.38,
            backgroundColor: theme.colors.surfaceLight,
          },
          unframed && styles.unframedPoster,
        ]}
      >
        {failed ? (
          <View style={styles.imageFallback}>
            <Ionicons name="image-outline" size={28} color={theme.colors.primarySoft} />
            <Text style={styles.meta}>Imagen no disponible</Text>
          </View>
        ) : (
          <Image source={item.image} style={styles.poster} onError={() => setFailed(true)} />
        )}
        {showRating && (
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={11} color={theme.colors.primarySoft} />
            <Text style={styles.badgeText}>{item.rating > 0 ? item.rating.toFixed(1) : '—'}</Text>
          </View>
        )}
        {rank !== undefined && (
          <View style={styles.rankBadge}>
            <Text style={styles.badgeText}>#{rank}</Text>
          </View>
        )}
      </View>
      {showTitle && (
        <View style={[styles.cardCaption, unframed && styles.unframedCaption]}>
          <Text numberOfLines={1} style={styles.animeTitle}>
            {item.title}
          </Text>
          {landscape && (
            <Text style={styles.smallRating}>
              ★ {item.rating > 0 ? item.rating.toFixed(1) : '—'}
            </Text>
          )}
        </View>
      )}
    </Pressable>
  );
}

export function Action({
  label,
  accessibilityLabel,
  onPress,
  icon,
  active = false,
  primary = false,
  disabled = false,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  icon?: IconName;
  active?: boolean;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      aria-selected={active}
      accessibilityState={{ disabled, selected: active }}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.action,
        (active || primary) && styles.actionActive,
        disabled && styles.disabled,
      ]}
    >
      {icon && (
        <Ionicons
          name={icon}
          size={17}
          color={primary || active ? theme.colors.text : theme.colors.primarySoft}
        />
      )}
      <Text style={[styles.actionText, (active || primary) && styles.actionTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function FollowButton({ following, onPress }: { following: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={following ? 'Dejar de seguir' : 'Seguir'}
      accessibilityState={{ selected: following }}
      onPress={onPress}
      style={({ pressed }) => [styles.followButton, { opacity: pressed ? 0.6 : 1 }]}
    >
      {following && <Ionicons name="checkmark" size={16} color={theme.colors.textSecondary} />}
      <Text style={[styles.followText, following && styles.followingText]}>
        {following ? 'Siguiendo' : 'Seguir'}
      </Text>
    </Pressable>
  );
}

export function Chips({
  options,
  value,
  onChange,
  variant = 'pill',
}: {
  options: string[];
  value: string;
  onChange: (value: string) => void;
  variant?: 'pill' | 'underline';
}) {
  const underlined = variant === 'underline';

  return (
    <ScrollView
      horizontal
      style={{ flexGrow: 0 }}
      showsHorizontalScrollIndicator={Platform.OS === 'web'}
      contentContainerStyle={[styles.chips, underlined && styles.underlineTabs]}
    >
      {options.map((option) => {
        const selected = value === option;

        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            accessibilityRole="button"
            aria-selected={selected}
            accessibilityState={{ selected }}
            style={[
              styles.chip,
              underlined && styles.underlineTab,
              selected && (underlined ? styles.underlineTabActive : styles.chipActive),
            ]}
          >
            <Text
              style={[
                styles.chipText,
                underlined && styles.underlineTabText,
                selected && (underlined ? styles.underlineTabTextActive : styles.chipTextActive),
              ]}
            >
              {option}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function EmptyState({
  title = 'No encontramos resultados',
  text = 'Probá con otra búsqueda o cambiá los filtros.',
  action,
  onPress,
  loading = false,
}: {
  title?: string;
  text?: string;
  action?: string;
  onPress?: () => void;
  loading?: boolean;
}) {
  return (
    <View style={styles.empty}>
      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} />
      ) : (
        <Ionicons name="sparkles-outline" size={32} color={theme.colors.primarySoft} />
      )}
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
      {action && onPress && <Action label={action} onPress={onPress} />}
    </View>
  );
}

export function Dialog({
  visible,
  title,
  text,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  text?: string;
  onClose: () => void;
  children?: ReactNode;
}) {
  if (!visible) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.modalBackdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Cerrar diálogo"
          onPress={onClose}
        />
        <View accessibilityViewIsModal style={styles.dialog}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.dialogContent}
          >
            <Text style={styles.emptyTitle}>{title}</Text>
            {text && <Text style={styles.dialogText}>{text}</Text>}
            {children}
            <Action label="Cerrar" onPress={onClose} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Indicadores: representación visual de un progreso ya calculado.
export function Progress({
  progress,
  value,
  total,
  label,
}: {
  value: number;
  total: number;
  progress?: number;
  label?: string;
}) {
  const percent = Math.min(100, Math.max(0, (progress ?? (total > 0 ? value / total : 0)) * 100));
  return (
    <View style={styles.progressWrap}>
      {label && (
        <Text style={styles.meta}>
          {label} · {value} / {total}
        </Text>
      )}
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: total, now: value }}
        style={styles.track}
      >
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
    </View>
  );
}

// Listas: resumen que recibe siempre la colección actualizada del contexto.
export function ListCard({ list }: { list: AnimeList }) {
  const { findUser } = useDirectory();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/perfil/listas/[id]', params: { id: list.id } })}
      style={[styles.separatedCard, { gap: 12 }]}
    >
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {list.animeIds.slice(0, 4).map((id) => {
          const anime = findAnime(id);
          return anime ? (
            <Image
              key={id}
              source={anime.image}
              style={{
                width: 48,
                height: 68,
                borderRadius: 6,
                backgroundColor: theme.colors.surfaceLight,
              }}
            />
          ) : null;
        })}
        <View style={{ justifyContent: 'center', paddingHorizontal: 8 }}>
          <Ionicons
            name={list.ordered ? 'podium-outline' : 'albums-outline'}
            size={24}
            color={theme.colors.primarySoft}
          />
        </View>
      </View>
      <Text style={styles.reviewCardTitle}>{list.title}</Text>
      <Text style={styles.meta}>
        Por {findUser(list.userId)?.name} · {list.animeIds.length} animes ·{' '}
        {list.ordered ? 'Top personal' : 'Colección'}
      </Text>
      <Text style={styles.reviewText}>{list.description}</Text>
      <Text style={styles.meta}>♡ {list.likes}</Text>
    </Pressable>
  );
}

// Acciones sociales sin caja; se usan igual en tarjetas y en el detalle.
export function SocialAction({
  icon,
  label,
  count,
  active,
  disabled = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  count?: number;
  active?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const color = active ? theme.colors.accentSoft : theme.colors.textSecondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count === undefined ? label : `${label}: ${count}`}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.socialAction,
        { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
      ]}
    >
      <Ionicons name={icon} size={23} color={color} />
      {count !== undefined && <Text style={{ color, fontSize: 13 }}>{count}</Text>}
    </Pressable>
  );
}

// Publicaciones y reviews: una tarjeta compartida; el feed agrega acciones y la ficha del anime.
export function SpoilerCover({ onReveal }: { onReveal: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Mostrar publicación con spoilers"
      onPress={(event) => {
        event.stopPropagation();
        onReveal();
      }}
      style={styles.spoilerCover}
    >
      <Ionicons name="eye-off-outline" size={30} color={theme.colors.textSecondary} />
      <Text style={styles.spoilerLabel}>Esta publicación podría contener spoilers</Text>
      <Text style={styles.meta}>Tocá para mostrar</Text>
    </Pressable>
  );
}
export function PublicationContent({
  review,
  numberOfLines,
  revealed,
  onReveal,
  hiddenAnimeId,
}: {
  review: Publication;
  numberOfLines?: number;
  revealed?: boolean;
  onReveal?: () => void;
  hiddenAnimeId?: string;
}) {
  const [visible, setVisible] = useState(false);
  const mentionedAnimeIds = publicationAnimeIds(review).filter((id) => id !== hiddenAnimeId);
  if (review.spoiler && !(revealed ?? visible))
    return <SpoilerCover onReveal={onReveal ?? (() => setVisible(true))} />;
  return (
    <View style={styles.reviewContent}>
      {(mentionedAnimeIds.length > 0 || review.tags.length > 0) && (
        <View style={styles.publicationTags}>
          {mentionedAnimeIds.map((id) => (
            <Pressable
              key={id}
              accessibilityRole="link"
              onPress={(event) => {
                event.stopPropagation();
                router.push({ pathname: '/explorar/anime/[id]', params: { id } });
              }}
            >
              <Text style={{ color: theme.colors.primarySoft }}>#{findAnime(id)?.title}</Text>
            </Pressable>
          ))}
          {review.tags.map((tag) => (
            <Pressable
              key={tag}
              accessibilityRole="link"
              onPress={(event) => {
                event.stopPropagation();
                router.push({
                  pathname: '/explorar/busqueda',
                  params: { type: 'Publicaciones', q: '#' + tag },
                });
              }}
            >
              <Text style={{ color: theme.colors.primarySoft }}>#{tag}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {review.title && <Text style={styles.reviewCardTitle}>{review.title}</Text>}
      <Text numberOfLines={numberOfLines} style={[styles.reviewText, styles.reviewCardBody]}>
        {review.text}
      </Text>
    </View>
  );
}
export function PublicationCard({
  review: suppliedReview,
  feed = false,
  contextAnimeId,
}: {
  review: Publication;
  feed?: boolean;
  contextAnimeId?: string;
}) {
  const store = useRemote();
  const current = store.rawPublications.get(suppliedReview.id);
  const review = current ? adaptPublication(current) : suppliedReview;
  const [sharing, setSharing] = useState(false);
  const { findUser } = useDirectory();
  const { user } = useSession();
  const { getLikedIds, toggleLike } = usePublications();
  const { getFollowingIds, toggleFollowing } = useSocial();
  const author = findUser(review.userId);
  const item = findAnime(review.animeId);
  const liked = user ? getLikedIds(user.id).includes(review.id) : false;
  useQuery(
    user && user.id !== review.userId && author?.isFollowing === undefined
      ? `/users/${review.userId}`
      : undefined,
  );
  const following = user ? getFollowingIds(user.id).includes(review.userId) : false;
  const openReview = () =>
    router.push({ pathname: '/inicio/review/[id]', params: { id: review.id } });
  return (
    <View style={[styles.review, styles.separatedCard]}>
      <View style={styles.reviewHeader}>
        <Avatar
          user={author}
          size={42}
          onPress={() =>
            router.push({ pathname: '/perfil/usuario/[id]', params: { id: review.userId } })
          }
        />
        <Pressable
          style={styles.heading}
          accessibilityRole="button"
          onPress={() =>
            router.push({ pathname: '/perfil/usuario/[id]', params: { id: review.userId } })
          }
        >
          <Text style={styles.reviewAuthor}>{author?.name ?? 'Usuario'}</Text>
          <Text style={styles.meta}>
            {review.kind === 'review' ? 'Review' : 'Publicación'} · {review.time}
          </Text>
        </Pressable>
        {review.rating !== undefined && (
          <Text style={styles.reviewRating}>★ {review.rating.toFixed(1)}</Text>
        )}
        {feed && user && user.id !== review.userId && (
          <FollowButton
            following={following}
            onPress={() => toggleFollowing(user.id, review.userId)}
          />
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir publicación"
        onPress={openReview}
        style={styles.reviewContent}
      >
        <PublicationContent
          key={review.id + String(review.spoiler)}
          review={review}
          numberOfLines={feed ? undefined : 3}
          hiddenAnimeId={item?.id ?? contextAnimeId}
        />
      </Pressable>
      {item && item.id !== contextAnimeId && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/explorar/anime/[id]', params: { id: item.id } })}
          style={styles.reviewHeader}
        >
          <Image source={item.image} style={{ width: 56, height: 80, borderRadius: 8 }} />
          <View style={styles.heading}>
            <Text style={styles.reviewAuthor}>{item.title}</Text>
            <Text style={styles.meta}>
              {item.year} · ★ {item.rating > 0 ? item.rating.toFixed(1) : '—'}
            </Text>
          </View>
        </Pressable>
      )}
      <View style={[styles.reviewHeader, { flexWrap: 'wrap' }]}>
        <SocialAction
          count={review.likes}
          label={liked ? 'Quitar like' : 'Dar like'}
          icon={liked ? 'heart' : 'heart-outline'}
          active={liked}
          disabled={!user}
          onPress={() => {
            if (user) toggleLike(user.id, review.id);
          }}
        />
        <SocialAction
          count={review.comments}
          label="Ver comentarios"
          icon="chatbubble-outline"
          onPress={openReview}
        />
        <SocialAction
          label="Compartir publicación"
          icon="share-social-outline"
          onPress={() => setSharing(true)}
        />
      </View>
      <Dialog
        visible={sharing}
        title="Compartir publicación"
        text="Demostración: esta publicación local todavía no tiene un enlace público para compartir."
        onClose={() => setSharing(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  publicationTags: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 6 },
  followButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
    minWidth: 88,
    paddingHorizontal: 8,
    flexShrink: 0,
  },
  followText: { color: theme.colors.primarySoft, fontSize: 12, fontWeight: '600' },
  followingText: { color: theme.colors.textSecondary },
  socialAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 6,
  },
  spoilerCover: {
    minHeight: 145,
    padding: 24,
    gap: 12,
    borderRadius: 16,
    backgroundColor: '#292F35',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spoilerLabel: { color: theme.colors.textSecondary, fontSize: 15, textAlign: 'center' },
  review: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 14,
    padding: 13,
    gap: 10,
  },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  separatedCard: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
    borderRadius: 0,
    paddingHorizontal: 0,
    paddingVertical: 16,
  },
  reviewAuthor: { color: theme.colors.primarySoft, fontSize: 13, fontWeight: '600' },
  reviewContent: { gap: 10 },
  reviewText: { color: theme.colors.text, fontSize: 13, lineHeight: 20 },
  reviewRating: { color: theme.colors.primarySoft, fontSize: 13, fontWeight: '600' },
  dialogContent: { padding: 22, gap: 16 },
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  heading: { flex: 1, minWidth: 0 },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  subtitle: { color: theme.colors.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 4 },
  back: { paddingVertical: 8 },
  avatar: {
    backgroundColor: theme.colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initial: { color: theme.colors.primarySoft, fontSize: 22, fontWeight: '700' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    minHeight: 44,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: theme.colors.text,
    fontSize: 13,
    paddingVertical: 12,
  },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    justifyContent: 'space-between',
    marginTop: 8,
  },
  sectionTitle: { color: theme.colors.text, fontSize: 17, fontWeight: '600', flex: 1 },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6 },
  link: { color: theme.colors.primarySoft, fontSize: 12 },
  animeCard: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  poster: { width: '100%', height: '100%' },
  unframedAnime: { backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0 },
  unframedPoster: { borderRadius: 10, overflow: 'hidden' },
  unframedCaption: { paddingHorizontal: 0 },
  ratingBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: theme.colors.primaryDark,
    borderRadius: 5,
    padding: 4,
  },
  rankBadge: {
    position: 'absolute',
    top: 5,
    left: 5,
    padding: 4,
    borderRadius: 4,
    backgroundColor: theme.colors.background,
  },
  badgeText: { color: theme.colors.text, fontWeight: '600', fontSize: 11 },
  cardCaption: { padding: 7, flexDirection: 'row', alignItems: 'center', gap: 3 },
  animeTitle: { color: theme.colors.text, fontSize: 12, fontWeight: '500', flex: 1 },
  smallRating: { color: theme.colors.primarySoft, fontSize: 10 },
  action: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  actionActive: { backgroundColor: theme.colors.primaryDark, borderColor: theme.colors.primary },
  actionText: {
    color: theme.colors.primarySoft,
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'center',
  },
  actionTextActive: { color: theme.colors.text },
  disabled: { opacity: 0.4 },
  chips: { gap: 7, paddingVertical: 4 },
  chip: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: theme.colors.surface,
  },
  chipActive: { backgroundColor: theme.colors.primaryDark, borderColor: theme.colors.primary },
  chipText: { color: theme.colors.textSecondary, fontSize: 12 },
  chipTextActive: { color: theme.colors.text },
  empty: {
    gap: 12,
    padding: 24,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
  },
  emptyTitle: { color: theme.colors.text, fontWeight: '600', fontSize: 18 },
  emptyText: {
    color: theme.colors.textSecondary,
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 20,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 22,
  },
  dialog: {
    width: '100%',
    maxWidth: theme.layout.maxWidth - 44,
    alignSelf: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.border,
    maxHeight: '85%',
    overflow: 'hidden',
  },
  dialogText: { color: theme.colors.textSecondary, fontSize: 14, lineHeight: 21 },
  progressWrap: { gap: 7 },
  track: {
    height: 5,
    backgroundColor: theme.colors.surfaceLight,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: theme.colors.primary, borderRadius: 4 },
  meta: { color: theme.colors.textSecondary, fontSize: 11 },
  imageFallback: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 6 },
  rankInsignia: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    backgroundColor: theme.colors.surfaceLight,
  },
  starRating: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  starHit: { alignItems: 'center', justifyContent: 'center' },
  starTouchAreas: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
  },
  starHalf: { flex: 1 },
  centeredText: {
    textAlign: 'center',
  },
  underlineTabs: {
    width: '100%',
    gap: 0,
    paddingVertical: 0,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },

  underlineTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderWidth: 0,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    borderRadius: 0,
    backgroundColor: 'transparent',
  },

  underlineTabActive: {
    backgroundColor: 'transparent',
    borderBottomColor: theme.colors.primary,
  },

  underlineTabText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },

  underlineTabTextActive: {
    color: theme.colors.primarySoft,
  },
  reviewCardTitle: {
    color: theme.colors.text,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    marginBottom: 5,
  },
  reviewCardBody: { color: theme.colors.textSoft },
});
