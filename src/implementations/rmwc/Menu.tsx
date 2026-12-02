// -*- coding: utf-8 -*-
/** @module Menu */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {ForwardedRef, ReactElement} from 'react'

import type {MDCMenuFoundation} from '@material/menu'
import type {MenuApi, MenuProps as RMWCMenuProps} from '@rmwc/menu'

import type {MenuProperties, MenuReference} from '../type'

import {forwardRef, memo as memoize, useImperativeHandle} from 'react'
import {useReferenceState} from 'react-generic-tools'

import {
    Menu as RMWCMenu, MenuItem, MenuSurface, MenuSurfaceAnchor
} from '@rmwc/menu'

import CircularProgress from './CircularProgress'
// endregion
export interface Reference extends MenuReference {
    surfaceAnchor: HTMLDivElement | null
    suggestionMenuAPI: MenuApi | null
    suggestionMenuFoundation: MDCMenuFoundation | null
}

/**
 * Menu component rendering options or a pending indicator.
 * @param properties - Component properties.
 * @param reference - Mutable reference to expose surface anchor and menu apis.
 * @returns React element.
 */
export const MenuInner = function(
    properties: MenuProperties, reference?: ForwardedRef<MenuReference | null>
): ReactElement {
    const [surfaceAnchorReference, setSurfaceAnchorReference] =
        useReferenceState<HTMLDivElement | null>(null)
    const [suggestionMenuAPIReference, setSuggestionMenuAPIReference] =
        useReferenceState<MenuApi | null>(null)
    const [
        suggestionMenuFoundationReference, setSuggestionMenuFoundationReference
    ] = useReferenceState<MDCMenuFoundation | null>(null)

    useImperativeHandle(
        reference,
        () => ({
            surfaceAnchor: surfaceAnchorReference,
            suggestionMenuAPI: suggestionMenuAPIReference,
            suggestionMenuFoundation: suggestionMenuFoundationReference,
            focusItem: (index: number) => {
                suggestionMenuAPIReference?.focusItemAtIndex(index)
            }
        }),
        [
            surfaceAnchorReference,
            suggestionMenuAPIReference,
            suggestionMenuFoundationReference
        ]
    )

    return <MenuSurfaceAnchor
        ref={setSurfaceAnchorReference}
        onKeyDown={properties.onKeyDown}
    >
        {properties.pending ?
            <MenuSurface
                anchorCorner="bottomLeft"
                className={
                    (properties.classNames ?? [])
                        .concat(properties.pendingClassNames ?? [])
                        .join(' ')
                }
                open
            >
                <CircularProgress size="large" />
            </MenuSurface> :
            <RMWCMenu
                anchorCorner="bottomLeft"

                apiRef={setSuggestionMenuAPIReference}
                className={properties.classNames?.join(' ')}

                focusOnOpen={false}
                foundationRef={setSuggestionMenuFoundationReference}
                onFocus={properties.onFocus}
                onSelect={properties.onSelect as RMWCMenuProps['onSelect']}
                open={properties.open}
            >{properties.options.map((item, index: number) =>
                    <MenuItem
                        className={properties.itemClassNames?.join(' ')}
                        key={index}
                    >{item}</MenuItem>
                )}</RMWCMenu>
        }
    </MenuSurfaceAnchor>
}
export const Menu = memoize(forwardRef(MenuInner)) as typeof MenuInner

export default Menu
