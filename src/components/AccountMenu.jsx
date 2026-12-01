import { ChevronDownIcon, ExternalLinkIcon, LogOutIcon } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** The signed-in Spotify account: avatar and name, opening a menu with the profile link and log out. */
export function AccountMenu({ me, onLogout }) {
  const name = me?.display_name || 'Your account';
  const photo = me?.images?.[me.images.length - 1]?.url; // smallest size Spotify returns
  const profileUrl = me?.external_urls?.spotify;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-10 gap-2 rounded-full pr-3 pl-1" aria-label={`Account: ${name}`}>
          <Avatar>
            {photo && <AvatarImage src={photo} alt="" />}
            <AvatarFallback className="bg-brand-gradient font-semibold text-primary-foreground">
              {name.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="hidden max-w-40 truncate font-medium sm:inline">{name}</span>
          <ChevronDownIcon data-icon="inline-end" className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="flex flex-col">
          <span className="truncate text-foreground">{name}</span>
          <span className="font-normal text-muted-foreground">Signed in with Spotify</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {profileUrl && (
            <DropdownMenuItem asChild>
              <a href={profileUrl} target="_blank" rel="noreferrer">
                <ExternalLinkIcon />
                Open profile in Spotify
              </a>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={onLogout}>
            <LogOutIcon />
            Log out
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
